#!/usr/bin/env python3
"""Local image analysis helper powered by bundled Cactus Mirage in ./model_mirage."""

import json
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from local_mirage import LocalMirage


def normalize_text_items(raw_text):
    items = []
    if not isinstance(raw_text, list):
        return items
    for entry in raw_text:
        if isinstance(entry, str) and entry.strip():
            items.append(entry.strip())
        elif isinstance(entry, dict):
            val = entry.get("text") or entry.get("content") or entry.get("value")
            if isinstance(val, str) and val.strip():
                items.append(val.strip())
    return items


def extract_capture_type(extract_result):
    form = extract_result.get("form", {}) if isinstance(extract_result, dict) else {}
    field = form.get("capture_type", {}) if isinstance(form, dict) else {}
    if not isinstance(field, dict):
        return None, None

    value = field.get("value")
    probs = field.get("probabilities", {})
    if isinstance(value, str) and value != "-":
        conf = probs.get(value) if isinstance(probs, dict) else None
        return value, round(float(conf), 3) if isinstance(conf, (int, float)) else None

    if isinstance(probs, dict):
        candidates = [
            (k, float(v))
            for k, v in probs.items()
            if k != "-" and isinstance(v, (int, float))
        ]
        if candidates:
            best_label, best_prob = max(candidates, key=lambda pair: pair[1])
            if best_prob >= 0.15:
                return best_label, round(best_prob, 3)

    return None, None


def format_list_phrase(items):
    if not items:
        return ""
    if len(items) == 1:
        return items[0]
    if len(items) == 2:
        return f"{items[0]} and {items[1]}"
    return ", ".join(items[:-1]) + f", and {items[-1]}"


def with_article(noun: str) -> str:
    clean = noun.strip()
    if not clean:
        return ""
    lower = clean.lower()
    if lower.startswith(("a ", "an ", "the ")):
        return clean
    article = "an" if lower[0] in "aeiou" else "a"
    return f"{article} {clean}"


def resolve_ref(val, id_to_name: dict) -> str:
    if val is None:
        return ""
    if isinstance(val, int) or (isinstance(val, str) and val.isdigit()):
        key = int(val)
        if key in id_to_name:
            return id_to_name[key]
    return str(val).strip()


def build_image_description(desc: dict, scene: dict, objects: list, id_to_name: dict, text_items: list, capture_type):
    """Synthesizes a clear 2-4 sentence description from Mirage's structured output."""
    sentences = []

    # Sentence 1: Capture type + scene context
    type_labels = {
        "photograph": "a photograph",
        "document": "a document image",
        "screen": "a screen capture or photo of a display",
        "graphic": "a digital graphic or illustration",
    }
    subject_intro = type_labels.get(capture_type, "an image")

    scene_phrases = []
    if scene.get("setting"):
        scene_phrases.append(f"set in {with_article(scene['setting'])}")
    elif scene.get("location"):
        scene_phrases.append(f"set in {with_article(scene['location'])}")
    if scene.get("style"):
        scene_phrases.append(f"with {with_article(scene['style'])} style")
    if scene.get("lighting"):
        scene_phrases.append(f"under {scene['lighting']} lighting")
    if scene.get("background"):
        bg = scene["background"].strip()
        if not bg.lower().endswith("background"):
            bg = f"{bg} background"
        scene_phrases.append(f"against {with_article(bg)}")

    if scene_phrases:
        sentences.append(f"This appears to be {subject_intro} {', '.join(scene_phrases[:3])}.")
    else:
        sentences.append(f"This appears to be {subject_intro} analyzed locally by Cactus Mirage.")

    # Sentence 2: Primary detected objects and placement
    if objects:
        lead = objects[0]
        lead_phrase = with_article(lead["name"])
        if lead.get("position"):
            lead_phrase = f"{lead_phrase} near the {lead['position']}"

        secondary = [with_article(obj["name"]) for obj in objects[1:4] if obj.get("name")]
        if secondary:
            sentences.append(
                f"The frame prominently features {lead_phrase}, along with {format_list_phrase(secondary)}."
            )
        else:
            sentences.append(f"The primary element visible in the frame is {lead_phrase}.")
    else:
        sentences.append("No distinct foreground objects were isolated with high confidence in the frame.")

    # Sentence 3: Relations, events, or extra scene details if available
    raw_relations = desc.get("relations") if isinstance(desc.get("relations"), list) else []
    raw_events = desc.get("events") if isinstance(desc.get("events"), list) else []
    detail_bits = []

    for ev in raw_events[:2]:
        if isinstance(ev, str) and ev.strip():
            detail_bits.append(ev.strip())
        elif isinstance(ev, dict):
            label = ev.get("description") or ev.get("name") or ev.get("action")
            if isinstance(label, str) and label.strip():
                detail_bits.append(label.strip())

    for rel in raw_relations[:2]:
        if isinstance(rel, str) and rel.strip():
            detail_bits.append(rel.strip())
        elif isinstance(rel, dict):
            subj = resolve_ref(rel.get("subject") if rel.get("subject") is not None else rel.get("from"), id_to_name)
            pred = str(rel.get("predicate") or rel.get("relation") or rel.get("type") or "").strip()
            obj = resolve_ref(rel.get("object") if rel.get("object") is not None else rel.get("to"), id_to_name)
            if subj and pred and obj:
                detail_bits.append(f"{with_article(subj)} {pred} {with_article(obj)}")

    if detail_bits:
        sentences.append(f"Spatial details in the frame show {format_list_phrase(detail_bits[:2])}.")

    # Sentence 4 (or 3): Visible OCR text if present
    if text_items:
        excerpt = "; ".join(text_items[:3])
        if len(excerpt) > 140:
            excerpt = excerpt[:137].rstrip() + "..."
        sentences.append(f"Legible text detected within the image reads: \"{excerpt}\".")
    elif len(sentences) < 3 and len(objects) > 1:
        top_scores = [obj["score"] for obj in objects[:3] if isinstance(obj.get("score"), (int, float))]
        if top_scores:
            avg_conf = round(sum(top_scores) / len(top_scores) * 100)
            sentences.append(
                f"Overall, {len(objects)} visual elements were identified with an average top-element confidence of {avg_conf}% and no legible text detected."
            )

    return " ".join(sentences[:4])


def analyze_image(image_path: str) -> dict:
    vision = LocalMirage()
    desc = vision.describe(image_path)
    ext = vision.extract(
        image_path,
        {
            "capture_type": {
                "enum": ["photograph", "document", "screen", "graphic"]
            }
        },
    )

    scene = desc.get("scene") if isinstance(desc.get("scene"), dict) else {}
    clean_scene = {str(k): str(v) for k, v in scene.items() if v is not None}

    raw_objects = desc.get("objects") if isinstance(desc.get("objects"), list) else []
    objects = []
    id_to_name = {}
    for obj in raw_objects[:10]:
        if not isinstance(obj, dict):
            continue
        name = obj.get("name")
        if not name:
            continue
        clean_name = str(name)
        obj_id = obj.get("id")
        if isinstance(obj_id, int):
            id_to_name[obj_id] = clean_name
        score = obj.get("score")
        objects.append(
            {
                "name": clean_name,
                "score": round(float(score), 3) if isinstance(score, (int, float)) else None,
                "position": str(obj.get("position")) if obj.get("position") else None,
            }
        )

    text_items = normalize_text_items(desc.get("text"))
    capture_type, capture_confidence = extract_capture_type(ext)
    description = build_image_description(desc, clean_scene, objects, id_to_name, text_items, capture_type)

    return {
        "description": description,
        "scene": clean_scene,
        "objects": objects,
        "text": text_items,
        "captureType": capture_type,
        "captureConfidence": capture_confidence,
        "model": "cactus-mirage-local",
    }


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Missing image path argument"}), file=sys.stderr)
        sys.exit(1)

    try:
        result = analyze_image(sys.argv[1])
        print(json.dumps(result, ensure_ascii=False))
    except Exception as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
