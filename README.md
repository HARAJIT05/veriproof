# 🛡️ Veriproof — Media Provenance Protocol

> **Cryptographic Capture-to-Chain Provenance & Offline AI Forensics** — Stamp raw camera captures on IPFS and Polygon at creation time, and inspect media with an offline forensic and Cactus Mirage pipeline.

[![Next.js](https://img.shields.io/badge/Next.js-16.3-black?logo=next.js)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19.2-61DAFB?logo=react)](https://react.dev)
[![Solidity](https://img.shields.io/badge/Solidity-0.8.20-363636?logo=solidity)](https://soliditylang.org)
[![Polygon](https://img.shields.io/badge/Polygon-Amoy_Testnet-8247E5?logo=polygon)](https://polygon.technology)
[![IPFS](https://img.shields.io/badge/IPFS-Pinata-65C2CB?logo=ipfs)](https://pinata.cloud)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## 📖 Overview

**Veriproof** combines two complementary verification layers against AI-generated misinformation and synthetic media:

1. **Cryptographic Origin Anchoring (`/`, `/verify/blockchain`)**  
   When an image is captured in-app, its SHA-256 digest is computed directly in browser memory before upload. The asset is pinned to IPFS via Pinata (`/api/pinata`), and its hash, IPFS CID, GPS coordinates, and validator block timestamp are written to the `MediaRegistry` smart contract on the Polygon Amoy testnet. Any third party can drag and drop the file later to confirm bit-exact provenance.

2. **Offline AI & Forensic Inspection (`/verify/ai-detection`)**  
   Even when an image was never anchored on-chain, Veriproof inspects it locally without external AI API calls. A bundled Cactus Mirage model (`./model_mirage/mirage.cact`) runs alongside a Python forensic pipeline (`scripts/forensic_analysis.py`) that cross-checks EXIF/XMP/PNG container metadata against visual plausibility, 2D FFT frequency spectra, Error Level Analysis (ELA), local noise variance, and double-JPEG compression artifacts.

---

## 🏗️ Architecture

```
Camera Capture ─▶ Client SHA-256 ─▶ /api/pinata (IPFS) ─▶ MediaRegistry.sol (Polygon Amoy)
                                                                  ↕
Verification UI ─▶ /verify/blockchain  ──▶ getMedia(hash) on-chain + local demo ledger
                └─▶ /verify/ai-detection ─▶ /api/analyze   (scripts/analyze_image.py + model_mirage)
                                         └─▶ /api/forensic  (scripts/forensic_analysis.py)
```

| Layer | Stack |
|---|---|
| **Frontend** | Next.js 16.3 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide React |
| **Blockchain** | Polygon Amoy Testnet, Solidity 0.8.20, Hardhat, Wagmi v3, Viem v2 |
| **Storage & Hashing** | Pinata IPFS (`pinata-web3`), client-side `crypto-js` SHA-256, `exifreader` |
| **Offline Visual Model** | Bundled Cactus Mirage (`model_mirage/mirage.cact` + native `libcactus` binaries in `model_mirage/bin/`) |
| **Forensics Engine** | Python (`numpy`, `scipy`, `pillow`) via `scripts/forensic_analysis.py` & `scripts/local_mirage.py` |

---

## ✨ Key Capabilities

- **Zero-Upload Blockchain Verification (`/verify/blockchain`):** Computes SHA-256 locally in the browser and queries `getMedia(hash)` on `MediaRegistry.sol` (with an optional browser local-storage demo ledger when testing offline).
- **Offline Bundled Cactus Mirage (`/api/analyze`):** Uses `scripts/local_mirage.py` over ctypes to load `./model_mirage/mirage.cact` and platform-matched native libraries (`macos-arm64`, `macos-x86_64`, `linux-arm64`, `linux-x86_64`) without requiring `pip install cactus` or internet access.
- **Metadata & Visual Consistency Forensics (`/api/forensic`):** Inspects EXIF/XMP/PNG text chunks for generator markers (ComfyUI, Stable Diffusion, Midjourney, DALL-E, Firefly, Flux, Google SynthID/Imagen, C2PA algorithmic tags), validates camera hardware plausibility against Mirage visual predictions, and generates FFT, ELA, and noise charts.
- **In-App Provenance Capture (`/`):** Captures live camera frames with browser geolocation (`latitude`, `longitude`, `accuracy`), pins via server-side `/api/pinata`, and anchors on Polygon Amoy.
- **Standalone CLI Verifier (`verify.py`):** Zero-dependency Python script to hash and verify any image or SHA-256 digest against the on-chain contract from a terminal.
- **Project Documentation:** Includes full academic documentation in [Veriproof_Project_Report.pdf](Veriproof_Project_Report.pdf) and [Veriproof_Project_Report.docx](Veriproof_Project_Report.docx).

---

## 🚀 Getting Started

### Prerequisites

- **Node.js ≥ 18** and `npm`
- **Python 3** with `numpy`, `scipy`, and `pillow` installed (needed for `/api/analyze` and `/api/forensic`)
- Browser Web3 wallet (such as [MetaMask](https://metamask.io)) switched to Polygon Amoy Testnet (needed for live on-chain writes; read-only verification works without a wallet)
- [Pinata](https://app.pinata.cloud) account & JWT token for IPFS pinning

### 1. Clone & Install

```bash
git clone https://github.com/HARAJIT05/veriproof.git
cd veriproof
npm install
pip install numpy scipy pillow
```

> **Note:** The Cactus Mirage runtime and weights are already bundled under `model_mirage/` (`mirage.cact` plus `libcactus` native libraries), so no `cactus` pip package or HuggingFace download is needed.

### 2. Configure Environment

```bash
cp .env.example .env.local
```

Configure `.env.local`:

| Variable | Purpose |
|---|---|
| `PINATA_JWT` | Server-side Pinata JWT for `/api/pinata` uploads |
| `NEXT_PUBLIC_GATEWAY_URL` | Pinata dedicated/public gateway hostname (e.g. `gateway.pinata.cloud`) |
| `POLYGON_AMOY_RPC` | Polygon Amoy RPC URL (defaults to `https://rpc-amoy.polygon.technology`) |
| `PRIVATE_KEY` | Deployer private key (used only when redeploying with Hardhat) |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | Deployed `MediaRegistry` contract address |

Optional runtime overrides for Python/Mirage execution:

| Variable | Purpose |
|---|---|
| `PYTHON_BIN` | Path to a specific Python interpreter/virtualenv having `numpy`, `scipy`, and `pillow` (defaults to `python3`) |
| `MIRAGE_MODEL_DIR` | Override directory containing `mirage.cact` (defaults to `./model_mirage`) |
| `CACTUS_LIB_PATH` | Explicit path override for `libcactus.dylib` / `libcactus.so` |

### 3. Run the App

```bash
# Development server
npm run dev

# Or production build & start
npm run build
npm run start
```

Available web routes:
- `http://localhost:3000/` — Live camera capture, IPFS pinning, and on-chain anchoring
- `http://localhost:3000/verify` — Verification hub
- `http://localhost:3000/verify/ai-detection` — Offline Cactus Mirage & forensic inspection
- `http://localhost:3000/verify/blockchain` — Client-side SHA-256 & `MediaRegistry` lookup

---

## 🔗 Smart Contract Deployment

`MediaRegistry.sol` is deployed on the Polygon Amoy Testnet:

> **Contract Address:** [`0x7F22b7d488914B02c01F54c33D62D2409540b641`](https://amoy.polygonscan.com/address/0x7F22b7d488914B02c01F54c33D62D2409540b641)

To deploy your own contract instance:

```bash
npx hardhat run contracts/scripts/deploy.js --network polygonAmoy
```

Update `NEXT_PUBLIC_CONTRACT_ADDRESS` in `.env.local` afterward.

---

## 🔍 CLI Verification (`verify.py`)

Verify an image file or existing SHA-256 hash directly from your terminal using only Python's standard library:

```bash
# Verify by image file path
python3 verify.py /path/to/image.jpg

# Verify by raw SHA-256 hex digest
python3 verify.py e3b0c44298fc1c149afbf4c8996fb924...
```

---

## 📁 Project Structure

```
/
├── contracts/
│   ├── MediaRegistry.sol             # Solidity provenance registry contract
│   └── scripts/deploy.js             # Hardhat deployment script
├── model_mirage/
│   ├── mirage.cact                   # Bundled offline Cactus Mirage weights (21 MB)
│   └── bin/                          # Prebuilt libcactus shared libraries (macOS & Linux)
├── scripts/
│   ├── local_mirage.py               # Ctypes wrapper for bundled model_mirage runtime
│   ├── analyze_image.py              # Mirage visual classification, scene & OCR script
│   └── forensic_analysis.py          # EXIF/XMP/PNG + Mirage consistency + FFT/ELA/noise pipeline
├── src/
│   ├── app/
│   │   ├── api/analyze/route.ts      # POST route running scripts/analyze_image.py
│   │   ├── api/forensic/route.ts     # POST route running scripts/forensic_analysis.py
│   │   ├── api/pinata/route.ts       # POST route pinning files to IPFS via Pinata
│   │   ├── verify/
│   │   │   ├── page.tsx              # Verification hub
│   │   │   ├── ai-detection/page.tsx # AI & forensic inspection UI
│   │   │   └── blockchain/page.tsx   # On-chain & demo ledger verification UI
│   │   ├── layout.tsx                # Root shell, navigation & Web3 providers
│   │   └── page.tsx                  # Capture workflow home page
│   ├── components/                   # CameraCapture, FileDropZone, ForensicCharts, MirageAnalysisSection, etc.
│   └── utils/                        # hashHelper.ts, web3Config.ts, forensicTypes.ts, mirageTypes.ts, ABI
├── verify.py                         # Zero-dependency CLI verification script
├── Veriproof_Project_Report.pdf      # Formatted technical project report (PDF)
├── Veriproof_Project_Report.docx     # Editable technical project report (DOCX)
├── .env.example                      # Environment variable template
└── hardhat.config.js                 # Hardhat configuration
```

---

## 🔐 Security & Detection Notes

| Area | Mechanism |
|---|---|
| **Bit-Exact Forgery** | Any pixel change produces a different client-side SHA-256 digest and fails on-chain match |
| **Browser Hashing** | Media digests are generated locally in the browser before transmission |
| **Validator Timestamps** | Anchored record timestamps are recorded on-chain by Polygon validators (`block.timestamp`) |
| **Secret Isolation** | `PINATA_JWT` is read exclusively inside `/api/pinata` on the server; `.env.local` is gitignored |
| **Offline Forensics** | Images inspected under `/verify/ai-detection` run locally with `scripts/` and `./model_mirage` rather than third-party AI APIs |

---

## 📜 License

Licensed under the **MIT License** — see [LICENSE](LICENSE).
