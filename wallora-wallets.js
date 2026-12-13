/* WALLORA unified Solana wallet discovery. */
import { getWallets } from 'https://esm.sh/@wallet-standard/app@1.1.0';
import { createDefaultAuthorizationCache, createDefaultChainSelector, createDefaultWalletNotFoundHandler, registerMwa } from 'https://esm.sh/@solana-mobile/wallet-standard-mobile@0.7.1';
const registry=getWallets();let cached=[];
function refresh(){try{cached=registry.get().filter(w=>Array.isArray(w.chains)&&w.chains.some(c=>String(c).startsWith('solana:'))&&w.features&&typeof w.features['standard:connect']?.connect==='function')}catch(_){cached=[]}window.WALLORA_WALLETS={list:()=>cached.slice()};window.dispatchEvent(new CustomEvent('wallora:wallets-changed'))}
registry.on('register',refresh);registry.on('unregister',refresh);refresh();
(async()=>{if(!/Android/i.test(navigator.userAgent||'')||!window.isSecureContext)return;try{registerMwa({appIdentity:{name:'WALLORA',uri:window.location.origin,icon:'favicon.ico'},authorizationCache:createDefaultAuthorizationCache(),chains:['solana:mainnet','solana:devnet'],chainSelector:createDefaultChainSelector(),onWalletNotFound:createDefaultWalletNotFoundHandler()})}catch(e){console.warn('[WALLORA] Mobile Wallet Adapter registration failed:',e)}refresh()})();
