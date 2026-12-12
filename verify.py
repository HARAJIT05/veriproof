#!/usr/bin/env python3
import sys
import os
import hashlib
import json
import urllib.request
from datetime import datetime

# MediaRegistry Contract Configuration on Polygon Amoy
CONTRACT_ADDRESS = "0x7F22b7d488914B02c01F54c33D62D2409540b641"
POLYGON_AMOY_RPC = "https://rpc-amoy.polygon.technology"

def calculate_sha256(filepath):
    """Calculates SHA-256 hash of a local image file"""
    hasher = hashlib.sha256()
    with open(filepath, 'rb') as f:
        while chunk := f.read(65536):
            hasher.update(chunk)
    return hasher.hexdigest()

def encode_abi_string(s):
    """Encodes a string parameter for EVM ABI function call"""
    b = s.encode('utf-8')
    offset = (32).to_bytes(32, 'big').hex()
    length = len(b).to_bytes(32, 'big').hex()
    padded_data = b.ljust((len(b) + 31) // 32 * 32, b'\x00').hex()
    return offset + length + padded_data

def query_polygon_contract(file_hash):
    """Queries MediaRegistry contract getMedia(fileHash) via eth_call RPC"""
    # function selector for getMedia(string) is 0x8a9203a9
    payload = {
        "jsonrpc": "2.0",
        "method": "eth_call",
        "params": [
            {
                "to": CONTRACT_ADDRESS,
                "data": "0x8a9203a9" + encode_abi_string(file_hash)
            },
            "latest"
        ],
        "id": 1
    }

    req = urllib.request.Request(
        POLYGON_AMOY_RPC,
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json'}
    )

    try:
        with urllib.request.urlopen(req, timeout=10) as response:
            res = json.loads(response.read().decode('utf-8'))
            raw_hex = res.get('result', '')
            if raw_hex and raw_hex != '0x' and len(raw_hex) > 130:
                return parse_get_media_result(raw_hex)
    except Exception:
        pass
    return None

def parse_get_media_result(hex_str):
    """Parses EVM tuple return: (address creator, string ipfsCID, uint256 timestamp, string locationData, bool exists)"""
    try:
        clean_hex = hex_str[2:]
        creator_word = clean_hex[0:64]
        creator = "0x" + creator_word[24:]

        timestamp = int(clean_hex[128:192], 16)

        exists = creator != "0x0000000000000000000000000000000000000000" and timestamp > 0
        if not exists:
            return None

        ipfs_offset = int(clean_hex[64:128], 16) * 2
        loc_offset = int(clean_hex[192:256], 16) * 2

        ipfs_len = int(clean_hex[ipfs_offset:ipfs_offset+64], 16) * 2
        ipfs_bytes = bytes.fromhex(clean_hex[ipfs_offset+64:ipfs_offset+64+ipfs_len])
        ipfs_cid = ipfs_bytes.decode('utf-8', errors='ignore')

        loc_len = int(clean_hex[loc_offset:loc_offset+64], 16) * 2
        loc_bytes = bytes.fromhex(clean_hex[loc_offset+64:loc_offset+64+loc_len])
        location_data = loc_bytes.decode('utf-8', errors='ignore')

        return {
            "creator": creator,
            "ipfsCID": ipfs_cid,
            "timestamp": timestamp,
            "locationData": location_data,
            "exists": True
        }
    except Exception:
        return None

def format_polygonscan_link(tx_or_hash):
    """Formats valid PolygonScan links for transactions or contract queries"""
    if not tx_or_hash or tx_or_hash.startswith("local_demo_"):
        return f"https://amoy.polygonscan.com/address/{CONTRACT_ADDRESS} (Demo Mode)"
    elif tx_or_hash.startswith("0x") and len(tx_or_hash) == 66:
        return f"https://amoy.polygonscan.com/tx/{tx_or_hash}"
    else:
        return f"https://amoy.polygonscan.com/address/{CONTRACT_ADDRESS}#readContract"

def run_mirage_analysis(filepath):
    """Runs local Cactus Mirage visual analysis on an image file"""
    try:
        scripts_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "scripts")
        if scripts_dir not in sys.path:
            sys.path.insert(0, scripts_dir)
        from analyze_image import analyze_image
        return analyze_image(filepath)
    except ImportError:
        return {"error": "cactus-compute is not installed (run: pip3 install -U cactus-compute)"}
    except Exception as exc:
        return {"error": str(exc)}

def print_mirage_section(analysis):
    print("--------------------------------------------------------")
    print("  VISUAL ANALYSIS (Cactus Mirage)")
    print("--------------------------------------------------------")
    if not analysis or analysis.get("error"):
        print(f"Status          : Unavailable ({analysis.get('error', 'unknown error')})")
        print("--------------------------------------------------------\n")
        return

    description = analysis.get("description")
    if description:
        print(f"Description     : {description}\n")

    capture_type = analysis.get("captureType")
    capture_conf = analysis.get("captureConfidence")
    if capture_type:
        conf_str = f" ({round(capture_conf * 100)}%)" if capture_conf is not None else ""
        print(f"Capture Class   : {capture_type}{conf_str}")

    scene = analysis.get("scene") or {}
    if scene:
        scene_summary = ", ".join(f"{k}={v}" for k, v in scene.items())
        print(f"Scene           : {scene_summary}")

    objects = analysis.get("objects") or []
    if objects:
        print("Detected Objects:")
        for obj in objects[:6]:
            score = obj.get("score")
            pos = obj.get("position")
            meta = []
            if pos:
                meta.append(pos)
            if score is not None:
                meta.append(f"{round(score * 100)}%")
            suffix = f" ({', '.join(meta)})" if meta else ""
            print(f"  - {obj.get('name')}{suffix}")
    else:
        print("Detected Objects: None")

    text_items = analysis.get("text") or []
    if text_items:
        print(f"OCR Text        : {' | '.join(text_items)}")

    print("--------------------------------------------------------\n")

def main():
    print("========================================================")
    print("  Anti-Deepfake Protocol — Terminal Verification CLI    ")
    print("========================================================")

    args = [a for a in sys.argv[1:] if a != "--no-ai"]
    skip_ai = "--no-ai" in sys.argv[1:]

    if not args:
        target_input = input("\n👉 Enter image file path, SHA-256 hash, or Transaction Hash: ").strip()
    else:
        target_input = args[0].strip()

    if not target_input:
        print("Error: No input provided.")
        sys.exit(1)

    is_local_file = os.path.isfile(target_input)
    if is_local_file:
        print(f"\n🔍 Reading local file: {target_input}")
        file_hash = calculate_sha256(target_input)
        file_size_kb = os.path.getsize(target_input) / 1024
        print(f"📦 File Size : {file_size_kb:.2f} KB")
    else:
        file_hash = target_input.lower()

    print(f"🔑 Target Hash: {file_hash}")
    print("🌐 Querying Polygon Amoy MediaRegistry Smart Contract...")

    record = query_polygon_contract(file_hash)

    if record and record.get('exists'):
        print("\n========================================================")
        print("    ✅ AUTHENTIC MEDIA PROOF VERIFIED ON-CHAIN")
        print("========================================================")
        print(f"👤 Creator Wallet   : {record.get('creator')}")
        print(f"📦 IPFS CID         : {record.get('ipfsCID')}")
        print(f"🌐 IPFS Gateway Link: https://ipfs.io/ipfs/{record.get('ipfsCID')}")
        print(f"📍 GPS Location     : {record.get('locationData')}")
        if record.get('timestamp'):
            dt = datetime.fromtimestamp(record['timestamp'])
            print(f"⏰ Timestamp (Local) : {dt.strftime('%b %d, %Y, %I:%M:%S %p')}")
        print(f"🔗 PolygonScan Link : {format_polygonscan_link(record.get('txHash'))}")
        print("========================================================\n")
    else:
        print("\n========================================================")
        print("    ❌ UNVERIFIED OR ALTERED MEDIA")
        print("========================================================")
        print("Warning: Hash not found on Polygon MediaRegistry contract.")
        print("This file is either AI-generated or modified after capture.")
        print(f"🔗 Smart Contract : https://amoy.polygonscan.com/address/{CONTRACT_ADDRESS}")
        print("========================================================\n")

    if is_local_file and not skip_ai:
        print("👁️  Running local Cactus Mirage visual analysis...")
        analysis = run_mirage_analysis(target_input)
        print_mirage_section(analysis)

if __name__ == "__main__":
    main()
