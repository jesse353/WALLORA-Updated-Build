# WALLORA Connect

## Current implementation

- Wallet connection is optional; browsing, creating, and saving wallpapers do not require a wallet.
- Browser-injected Solana providers are detected for Phantom, Solflare, and Backpack (with a generic Solana provider fallback).
- On Android browsers without an injected provider, WALLORA uses the official Solana Mobile Seeker Connect Wallet Standard SDK.
- The Seeker Connect integration requests the public account address only. This flow does not request signatures or transactions.
- The SOL balance display uses a read-only `getBalance` JSON-RPC request against Solana mainnet.
- The linked address is not proof of wallet ownership. Token/NFT ownership checks and wallet-based sign-in are not implemented.

## Seeker Connect prerequisite

Before using Seeker Connect with the Solana Mobile relay, the dApp owner must review and accept the relay terms in the official Solana Mobile quickstart:

https://docs.solanamobile.com/solana-mobile-stack/seeker-connect-quickstart

The browser integration registers WALLORA with `relay.solanamobile.com`. The relay transports encrypted session data; wallet approval is still required.

## Browser expectations

- Seeker: open the deployed website in the device browser or Chrome, not an in-app WebView.
- iPhone: use a supported wallet's in-app browser so its provider is available to the page. Ordinary Safari without a wallet provider cannot connect through this injected-provider path.
- Desktop: use a browser with a supported Solana wallet extension installed.

## Safety boundaries

- Never request, store, or transmit a seed phrase or private key.
- Do not treat a connected address as verified ownership.
- Do not add transaction signing, token transfers, NFT gating, or wallet-based authentication without a separate reviewed feature and explicit user approval.
- The public RPC balance request is read-only and may be rate-limited by the RPC provider.
