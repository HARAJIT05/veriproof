# 🛡️ Anti-Deepfake Protocol

> **Hardware-to-IPFS Media Provenance** — A zero-trust, tamper-proof system that cryptographically stamps photos the moment they are captured, proving authenticity against AI-generated deepfakes.

[![Next.js](https://img.shields.io/badge/Next.js-16.3-black?logo=next.js)](https://nextjs.org)
[![Solidity](https://img.shields.io/badge/Solidity-0.8.20-363636?logo=solidity)](https://soliditylang.org)
[![Polygon](https://img.shields.io/badge/Polygon-Amoy_Testnet-8247E5?logo=polygon)](https://polygon.technology)
[![IPFS](https://img.shields.io/badge/IPFS-Pinata-65C2CB?logo=ipfs)](https://pinata.cloud)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## 📖 Overview

The **Anti-Deepfake Protocol** combats AI-generated misinformation by establishing an immutable media provenance chain. When a user captures a photo:

1. The raw image is **SHA-256 hashed** client-side (in browser memory, never leaving the device unprocessed)
2. The file is **pinned to IPFS** via Pinata for permanent, decentralized storage
3. The hash, IPFS CID, GPS coordinates, and timestamp are **anchored on the Polygon blockchain** via a Solidity smart contract

Any third party — journalist, court, or public auditor — can later **verify authenticity** by dragging-and-dropping the image into the Verification Portal. Even a single-pixel AI alteration produces a completely different hash, making forgery detectable.

---

## 🏗️ Architecture

```
User Camera → SHA-256 Hash (Browser) → Pinata IPFS → Polygon Smart Contract
                                                              ↕
                              Verification Portal ← getMedia(hash) Query
```

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS |
| **Blockchain** | Polygon Amoy Testnet, Solidity 0.8.20, Hardhat |
| **Web3 Client** | Wagmi v3, Viem v2 |
| **Decentralized Storage** | IPFS via Pinata (`pinata-web3` SDK) |
| **Hashing** | `crypto-js` SHA-256 (strictly client-side) |

---

## ✨ Features

- 📸 **Secure Capture** — In-app camera using native HTML5 API; image never passes through a server before hashing
- 🔐 **Client-Side Hashing** — SHA-256 generated in browser memory using `crypto-js`
- 🌍 **GPS Metadata** — Geolocation API captures `latitude`, `longitude`, and `accuracy`
- 🗂️ **IPFS Storage** — Files pinned via Pinata server-side API route (JWT key never exposed to client)
- ⛓️ **Blockchain Anchoring** — `registerMedia()` on-chain via Wagmi/Viem wallet transaction
- 🔍 **Verification Portal** — Drag-and-drop verifier at `/verify`; zero file upload, pure on-chain lookup
- 🖥️ **CLI Verifier** — `verify.py` for terminal-based hash verification without a browser

---

## 🚀 Getting Started

### Prerequisites

- Node.js ≥ 18
- A browser wallet (e.g., [MetaMask](https://metamask.io)) connected to Polygon Amoy Testnet
- A [Pinata](https://app.pinata.cloud) account with an API key
- Some test MATIC on Polygon Amoy ([Faucet](https://faucet.polygon.technology))

### 1. Clone & Install

```bash
git clone https://github.com/YOUR_USERNAME/anti-deepfake-protocol.git
cd anti-deepfake-protocol
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env.local
```

Open `.env.local` and fill in your credentials:

| Variable | Description |
|---|---|
| `PINATA_JWT` | Your Pinata JWT token from [app.pinata.cloud/developers/api-keys](https://app.pinata.cloud/developers/api-keys) |
| `NEXT_PUBLIC_GATEWAY_URL` | Your Pinata gateway URL (e.g., `gateway.pinata.cloud`) |
| `POLYGON_AMOY_RPC` | Polygon Amoy RPC endpoint |
| `PRIVATE_KEY` | Deployer wallet private key (for Hardhat deployment only, never commit this) |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | Deployed `MediaRegistry` contract address |

### 3. Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to use the capture interface.  
Open [http://localhost:3000/verify](http://localhost:3000/verify) for the verification portal.

---

## 🔗 Smart Contract Deployment

The `MediaRegistry` contract is pre-deployed on Polygon Amoy Testnet:

> **Contract Address:** [`0x7F22b7d488914B02c01F54c33D62D2409540b641`](https://amoy.polygonscan.com/address/0x7F22b7d488914B02c01F54c33D62D2409540b641)

To deploy your own instance:

```bash
# Ensure PRIVATE_KEY and POLYGON_AMOY_RPC are set in .env.local
npx hardhat run contracts/scripts/deploy.js --network polygonAmoy
```

Then update `NEXT_PUBLIC_CONTRACT_ADDRESS` in your `.env.local`.

---

## 🔍 CLI Verification Tool

Verify any image directly from your terminal without opening a browser:

```bash
# Verify by file path
python3 verify.py /path/to/image.jpg

# Verify by known SHA-256 hash
python3 verify.py e3b0c44298fc1c149afbf4c8996fb924...
```

---

## 📁 Project Structure

```
/
├── contracts/
│   ├── MediaRegistry.sol       # Core Solidity smart contract
│   └── scripts/
│       └── deploy.js           # Hardhat deployment script
├── src/
│   ├── app/
│   │   ├── api/pinata/         # Server-side Pinata upload route (hides JWT)
│   │   ├── verify/             # Verification portal page
│   │   ├── layout.tsx          # Root layout with Web3 Provider
│   │   └── page.tsx            # Capture camera page
│   ├── components/
│   │   ├── CameraCapture.tsx   # HTML5 camera + GPS + hash + IPFS + blockchain
│   │   ├── ConnectWallet.tsx   # Wagmi wallet connect button
│   │   ├── DragDropVerify.tsx  # Drag-and-drop verifier component
│   │   └── Providers.tsx       # Wagmi/TanStack Query providers
│   └── utils/
│       ├── hashHelper.ts       # SHA-256 hashing + metadata extraction
│       ├── web3Config.ts       # Wagmi chain configuration
│       └── contractAbi.json    # MediaRegistry ABI
├── verify.py                   # CLI verification tool (no dependencies)
├── test.py                     # Pinata API connection test script
├── .env.example                # Environment variable template
└── hardhat.config.js           # Hardhat configuration
```

---

## 🔐 Security Model

| Threat | Mitigation |
|---|---|
| **AI Deepfake / Pixel Alteration** | Even 1 altered pixel changes the SHA-256 hash completely — verification fails |
| **Man-in-the-Middle Attack** | Hashing happens strictly in browser memory, before any network transmission |
| **Central Server Failure** | Files on IPFS (peer-to-peer); provenance on Polygon (decentralized) |
| **Backdated Timestamps** | Timestamps are set by Polygon block validators, not the user |
| **Pinata JWT Exposure** | JWT is a server-side env var; client only calls `/api/pinata` (Next.js API route) |

---

## 📜 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
