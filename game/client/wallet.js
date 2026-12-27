// Finds Solana wallets in this browser through the open Wallet Standard. It can only ask: the wallet shows
// every request to the player, and the keys never leave the wallet.
(() => {
  const found = new Map(),
    ok = w => w?.features?.['standard:connect'] && w.features['solana:signMessage'] && w.features['solana:signTransaction'];
  const register = (...ws) => {
      for (const w of ws) if (ok(w)) found.set(w.name, w);
      return () => {};
    },
    api = Object.freeze({ register });
  addEventListener('wallet-standard:register-wallet', e => {
    try {
      e.detail(api);
    } catch {}
  });
  const look = () => dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api }));
  look();
  const hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join(''),
    b64 = b => btoa(String.fromCharCode(...b)),
    un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  let now = null; // { w, account }
  const why = e =>
    /reject|denied|cancel|declin/i.test(e?.message || '')
      ? 'You said no in the wallet. Nothing happened.'
      : 'The wallet did not answer as expected. Nothing was sent.';
  async function connect(name, silent) {
    const w = found.get(name);
    if (!w) return null;
    const r = await w.features['standard:connect'].connect(silent ? { silent: true } : undefined),
      account = (r.accounts?.length ? r.accounts : w.accounts)[0];
    return account ? (now = { w, account }) : null;
  }
  window.__wallet = {
    names: () => {
      look();
      return [...found.keys()];
    },
    async link(name) {
      try {
        const c = await connect(name);
        if (!c) return { err: 'The wallet shared no account.' };
        const t = await window.__ask('link-text');
        if (t.err) return t;
        const [o] = await c.w.features['solana:signMessage'].signMessage({ account: c.account, message: new TextEncoder().encode(t.text) });
        const a = await window.__ask('link', { addr: c.account.address, sig: hex(o.signature) });
        if (!a.err) localStorage.setItem('classic-wallet', name);
        return a;
      } catch (e) {
        return { err: why(e) };
      }
    },
    async claimReward(from,tx) {
      try {
        if (now?.account.address !== from) await connect(localStorage.getItem('classic-wallet') || '');
        if (now?.account.address !== from) return {err:'Switch to the linked account first.'};
        const send=now.w.features['solana:signAndSendTransaction'];
        if (!send) return {err:'This wallet cannot submit Solana mainnet claims.'};
        const [result]=await send.signAndSendTransaction({account:now.account,chain:'solana:mainnet',transaction:un64(tx)});
        if (!result?.signature) throw new Error('missing signature');
        return {note:'Submitted. Check your wallet history for confirmation before trying again.'};
      }catch{return {err:'Status unknown. Check your wallet history before retrying.'};}
    },
    async sign(from, tx) {
      try {
        if (now?.account.address !== from) await connect(localStorage.getItem('classic-wallet') || '');
        if (now?.account.address !== from) return { err: 'Switch your wallet to the linked account first.' };
        const [o] = await now.w.features['solana:signTransaction'].signTransaction({ account: now.account, transaction: un64(tx) });
        return { tx: b64(o.signedTransaction) };
      } catch (e) {
        return { err: why(e) };
      }
    },
  };
})();
