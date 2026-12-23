/* WALLORA unified Solana wallet discovery.
   Wallet Standard covers compatible wallets; Mobile Wallet Adapter registers
   the native Android/Seeker route. Direct injected providers remain a fallback. */
/* Native Seeker bridge: expose the installed MWA wallet as a normal
   injected Solana provider so the existing wallet picker and sign-in flow use it. */
if (window.WalloraNativeMWA && typeof window.WalloraNativeMWA.isWalletAvailable === 'function') {
  const pending = new Map();
  let requestId = 0;
  const callNative = (method, ...args) => new Promise((resolve, reject) => {
    const id = String(++requestId);
    pending.set(id, { resolve, reject });
    try { window.WalloraNativeMWA[method](id, ...args); }
    catch (error) { pending.delete(id); reject(error); }
  });
  const toBase64 = bytes => {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  };
  const fromBase64 = value => {
    const binary = atob(value);
    return Uint8Array.from(binary, char => char.charCodeAt(0));
  };
  window.WalloraNativeWalletResult = (id, success, value) => {
    const request = pending.get(String(id));
    if (!request) return;
    pending.delete(String(id));
    if (success) request.resolve(value);
    else request.reject(new Error(value || 'Native wallet request failed.'));
  };
  if (window.WalloraNativeMWA.isWalletAvailable()) {
    window.WalloraNativeWallet = {
      publicKey: null,
      async connect() {
        const address = await callNative('connectWallet');
        this.publicKey = { toString: () => address };
        return { publicKey: this.publicKey };
      },
      async disconnect() {
        await callNative('disconnectWallet');
        this.publicKey = null;
      },
      async signMessage(message) {
        const bytes = message instanceof Uint8Array ? message : new Uint8Array(message);
        const signature = await callNative('signMessage', toBase64(bytes));
        return { signature: fromBase64(signature) };
      }
    };
  }
}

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
      appIdentity:{name:'WALLORA',uri:window.location.origin,icon:'favicon.ico'},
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
