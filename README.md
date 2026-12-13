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
   When an image is captured or uploaded on `/`, its SHA-256 digest is computed directly in browser memory before transmission. The asset is pinned to IPFS via Pinata (`/api/pinata`), exposing direct gateway links and **`Copy CID`** actions, and its hash, IPFS CID, GPS coordinates, and timestamp can be anchored to `MediaRegistry.sol` on Polygon Amoy (or recorded in the browser demo ledger when no wallet is connected).

2. **Offline AI & Forensic Inspection (`/verify/ai-detection`)**  
   Inspects any image locally without third-party AI APIs. A bundled Cactus Mirage model (`./model_mirage/mirage.cact`) runs alongside `scripts/forensic_analysis.py` to check EXIF/XMP/PNG container tags (including C2PA Content Credentials), camera exposure vs. scene lighting plausibility, 2D FFT frequency spectra, Error Level Analysis (ELA), noise consistency, JPEG Benford deviation, and color correlations — presented with per-section **Authentic Image vs. Current Image vs. Difference** comparison tables.

---

## 🏗️ Architecture

```
Camera Capture ─▶ Client SHA-256 ─▶ /api/pinata (IPFS) ─▶ MediaRegistry.sol (Polygon Amoy)
                                                                  ↕
Verification UI ─▶ /verify/blockchain  ──▶ getMedia(hash) on-chain + local demo ledger + CID/URL copy
                └─▶ /verify/ai-detection ─▶ /api/forensic  (scripts/forensic_analysis.py + model_mirage)
                                         └─▶ /api/analyze   (scripts/analyze_image.py + model_mirage)
```

| Layer | Stack |
|---|---|
| **Frontend** | Next.js 16.3 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide React |
| **Blockchain** | Polygon Amoy Testnet (`chainId: 80002`), Solidity 0.8.20, Hardhat, Wagmi v3, Viem v2 |
| **Storage & Hashing** | Pinata IPFS (`pinata-web3`), client-side `crypto-js` SHA-256, `exifreader` |
| **Offline Visual Model** | Bundled Cactus Mirage (`model_mirage/mirage.cact` + native `libcactus` binaries in `model_mirage/bin/`) |
| **Forensics Engine** | Python 3 (`numpy`, `scipy`, `pillow`) via `scripts/forensic_analysis.py` & `scripts/local_mirage.py` |

---

## ✨ Key Capabilities

- **Capture, IPFS Pinning & Copyable Media Links (`/`):** Computes SHA-256 locally, pins to live Pinata IPFS (`/api/pinata`), displays clickable **Pinata** / **ipfs.io** URLs plus **`Copy CID`** and **`Copy Link`**, and keeps a persistent **Uploaded Media Links** card synced in local storage across captures.
- **Zero-Upload Blockchain Verification (`/verify/blockchain`):** Computes SHA-256 in the browser and queries `getMedia(hash)` on `MediaRegistry.sol` plus the browser's local demo cache, displaying clickable Pinata / `ipfs.io` URLs, **`Copy CID`**, and EXIF metadata.
- **Offline Bundled Cactus Mirage (`/api/analyze`):** Uses `scripts/local_mirage.py` over ctypes to load `./model_mirage/mirage.cact` and prebuilt native libraries (`macos-arm64`, `macos-x86_64`, `linux-arm64`, `linux-x86_64`) without `pip install cactus` or internet access.
- **Forensic Pipeline & Baseline Comparisons (`/api/forensic`):** Scans EXIF/XMP/PNG/C2PA signatures (OpenAI/ChatGPT, Google SynthID/Imagen, Midjourney, Stable Diffusion, ComfyUI, Firefly, Flux), validates camera plausibility and exposure, decodes slightly truncated JPEGs safely (`LOAD_TRUNCATED_IMAGES = True`), and shows **Authentic Image vs. Current Image vs. Difference** across all 7 forensic sections.
- **Standalone CLI Tools:** Zero-dependency `verify.py` for on-chain lookup plus direct Python CLI execution for `scripts/analyze_image.py` and `scripts/forensic_analysis.py`.
- **Project Documentation:** Includes Brainware University formatted reports in [Veriproof_Project_Report.pdf](Veriproof_Project_Report.pdf) and [Veriproof_Project_Report.docx](Veriproof_Project_Report.docx).

---

## 🚀 Setup & Installation

### Prerequisites

- **Node.js ≥ 18** and `npm`
- **Python 3** with **`numpy`**, **`scipy`**, and **`pillow`** installed (required by `/api/analyze` and `/api/forensic`)
- **Pinata Account JWT** from [app.pinata.cloud/developers/api-keys](https://app.pinata.cloud/developers/api-keys) for real IPFS uploads *(without it, `/api/pinata` falls back to offline simulated demo CIDs)*
- **MetaMask (or compatible EVM wallet)** on Polygon Amoy Testnet *(optional — required only for writing on-chain transactions via **Connect Wallet**; read-only verification and AI forensics work with no wallet)*

### 1. Clone the Repository & Install Node Dependencies

```bash
git clone https://github.com/HARAJIT05/veriproof.git
cd veriproof
npm install
```

### 2. Install Python Dependencies

Install directly into your system Python 3 or inside a dedicated virtual environment:

```bash
# Option A: System Python 3
pip3 install numpy scipy pillow

# Option B: Isolated virtual environment (recommended)
python3 -m venv .venv
source .venv/bin/activate
pip install numpy scipy pillow
```

> **Note:** Cactus Mirage weights (`model_mirage/mirage.cact`, 21 MB) and native libraries (`model_mirage/bin/`) are already included in the repository. No `pip install cactus` or external model download is needed.

### 3. Configure `.env.local`

Create your local environment file from `.env.example` (`.env.local` is gitignored):

```bash
cp .env.example .env.local
```

Fill in `.env.local`:

| Variable | Required? | Description |
|---|---|---|
| `PINATA_JWT` | Required for live IPFS | Your **Pinata JWT** token (`eyJ...`) — note `pinata-web3` requires the full JWT, not just the 20-char API key. Leaving this as placeholder triggers offline simulated `bafybeig...` CIDs. |
| `NEXT_PUBLIC_GATEWAY_URL` | Optional | Your Pinata gateway host without `https://` (defaults to `gateway.pinata.cloud`). |
| `POLYGON_AMOY_RPC` | Optional | Polygon Amoy RPC URL (defaults to `https://rpc-amoy.polygon.technology`; if that endpoint times out, use `https://polygon-amoy.drpc.org` or an Alchemy/Infura Amoy URL). |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | Optional / Hardhat | `MediaRegistry` contract address. *(Deploy your own contract with Hardhat below for live public PolygonScan lookups, as the default example address has no deployed bytecode.)* |
| `PRIVATE_KEY` | Hardhat deploy only | Deployer wallet private key used exclusively by `hardhat.config.js` when deploying `MediaRegistry.sol`. Never commit this. |

Optional Python / Mirage runtime overrides (set in `.env.local` if using a virtual environment or custom model location):

| Variable | Purpose |
|---|---|
| `PYTHON_BIN` | Path to Python interpreter with `numpy`, `scipy`, and `pillow` (e.g., `/path/to/veriproof/.venv/bin/python`; defaults to `python3`). |
| `MIRAGE_MODEL_DIR` | Directory containing `mirage.cact` (defaults to `./model_mirage`). |
| `CACTUS_LIB_PATH` | Explicit shared library path override (`libcactus.dylib` / `libcactus.so`). |

---

## ▶️ How to Run

### Option 1: Development Server (Recommended while editing)

```bash
npm run dev
```

### Option 2: Production Build & Start (Recommended for testing/demo)

```bash
npm run lint
npm run build
npm run start -- -p 3000
```

Once running, open in your browser:

- **Capture & Upload to IPFS:** `http://localhost:3000/`
- **Verification Hub:** `http://localhost:3000/verify`
- **AI & Forensic Detection:** `http://localhost:3000/verify/ai-detection`
- **Blockchain & CID Verification:** `http://localhost:3000/verify/blockchain`

### Option 3: Direct Python CLI Execution (No Browser Needed)

```bash
# 1. Run local Cactus Mirage visual inspection
python3 scripts/analyze_image.py /path/to/image.jpg

# 2. Run full forensic & metadata consistency pipeline (JSON output)
python3 scripts/forensic_analysis.py /path/to/image.jpg

# 3. Verify image or SHA-256 hash against MediaRegistry contract (stdlib only)
python3 verify.py /path/to/image.jpg
python3 verify.py <64-char-sha256-hex>
```

---

## 🔗 Deploying Your Own Contract (Public Blockchain Proof)

Writing real public records on Polygon Amoy is **free in real money** (uses test POL from `https://faucet.polygon.technology/`):

1. Add a funded Amoy testnet deployer wallet's `PRIVATE_KEY` and a reliable `POLYGON_AMOY_RPC` (e.g., `https://polygon-amoy.drpc.org`) to `.env.local`.
2. Deploy `contracts/MediaRegistry.sol`:
   ```bash
   npx hardhat run contracts/scripts/deploy.js --network polygonAmoy
   ```
3. Paste the deployed address into `NEXT_PUBLIC_CONTRACT_ADDRESS` in `.env.local` (and `CONTRACT_ADDRESS` in `verify.py` if using CLI verification), rebuild (`npm run build`), and restart the app.
4. Connect MetaMask (switched to **Polygon Amoy**, chain ID `80002`) via the **Connect Wallet** button on `/` to sign `registerMedia` transactions.

---

## 🌐 Verifying Shared CIDs & Content Credentials Externally

Once a file is pinned to IPFS, anyone you share the **CID** (via **Copy CID**) with can inspect it publicly:

- **Direct File Retrieval:** `https://gateway.pinata.cloud/ipfs/<CID>` or `https://ipfs.io/ipfs/<CID>`
- **IPFS Network Availability Check:** `https://check.ipfs.network/`
- **CID Cryptographic Inspector:** `https://cid.ipfs.tech/#<CID>`
- **IPLD Merkle-DAG Explorer:** `https://explore.ipld.io/#/explore/<CID>`
- **C2PA / Generative AI Content Credentials Check:** `https://verify.contentauthenticity.org/`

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
│   ├── components/                   # CameraCapture, FileDropZone, ForensicAnalysisSection, etc.
│   └── utils/                        # hashHelper.ts, web3Config.ts, forensicTypes.ts, ABI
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
| **Bit-Exact Forgery** | Any pixel change produces a different client-side SHA-256 digest and fails matching |
| **Browser Hashing** | Media digests are generated locally in browser memory before transmission |
| **Validator Timestamps** | Anchored on-chain timestamps are set by Polygon validators (`block.timestamp`) |
| **Secret Isolation** | `PINATA_JWT` is read exclusively server-side in `/api/pinata`; `.env.local` is gitignored |
| **Offline Forensics** | Images inspected under `/verify/ai-detection` run locally with `scripts/` and `./model_mirage` rather than external AI APIs |

---

## 📜 License

Licensed under the **MIT License** — see [LICENSE](LICENSE).
