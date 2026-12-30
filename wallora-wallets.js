/* WALLORA unified Solana wallet discovery.
   Wallet Standard covers compatible wallets; Mobile Wallet Adapter registers
   the native Android/Seeker route. Direct injected providers remain a fallback. */
let registry=null,cached=[];
function refresh(){
  try{
    cached=registry?registry.get().filter(w=>
      Array.isArray(w.chains)&&w.chains.some(c=>String(c).startsWith('solana:'))&&
      w.features&&typeof w.features['standard:connect']?.connect==='function'
    ):[];
  }catch(_){cached=[]}
  window.WALLORA_WALLETS={list:()=>cached.slice()};
  window.dispatchEvent(new CustomEvent('wallora:wallets-changed'));
}
(async()=>{
  try{
    const standard=await import('https://esm.sh/@wallet-standard/app@1.1.0');
    registry=standard.getWallets();
    registry.on('register',refresh);
    registry.on('unregister',refresh);
    refresh();
  }catch(error){
    window.WALLORA_WALLETS={list:()=>[]};
    console.warn('[WALLORA] Wallet Standard discovery unavailable:',error);
  }
  if(!/Android/i.test(navigator.userAgent||'')||!window.isSecureContext)return;
  try{
    const mwa=await import('https://esm.sh/@solana-mobile/wallet-standard-mobile@0.7.1');
    mwa.registerMwa({
      appIdentity:{name:'WALLORA',uri:window.location.origin,icon:'./apple-touch-icon.png'},
      authorizationCache:mwa.createDefaultAuthorizationCache(),
      chains:['solana:mainnet','solana:devnet'],
      chainSelector:mwa.createDefaultChainSelector(),
      onWalletNotFound:mwa.createDefaultWalletNotFoundHandler()
    });
  }catch(error){
    console.warn('[WALLORA] Mobile Wallet Adapter registration failed:',error);
  }
  refresh();
})();
