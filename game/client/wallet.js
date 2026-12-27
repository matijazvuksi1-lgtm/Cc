// Finds Solana wallets in this browser through the open Wallet Standard. It can only ask: the wallet shows
// every request to the player, and the keys never leave the wallet.
(() => {
  const found = new Map(),
    ok = w => w?.features?.['standard:connect'] && w.features['solana:signMessage'];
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
  function chooseUsername(addr) {
    return new Promise(resolve => {
      const dialog = document.createElement('dialog');
      dialog.className='card';
      dialog.style.cssText='max-width:min(420px,92vw);margin:auto;padding:24px;color:white;background:#16252b;border:1px solid #679789;border-radius:16px;pointer-events:auto';
      const form=document.createElement('form');
      form.innerHTML=`<h2>Choose your username</h2><p>One permanent name per wallet. It will be public.</p>
        <label>Username<input name="username" autocomplete="off" placeholder="Your username" maxlength="16" required
        style="display:block;width:100%;margin:12px 0;padding:12px;font-size:18px;background:white;color:#142327;pointer-events:auto"></label>
        <p role="status">Use 3–16 letters, numbers or underscores.</p>
        <button type="submit" class="go">Continue to wallet</button> <button type="button">Cancel</button>`;
      dialog.append(form);
      document.body.append(dialog);
      const input=form.querySelector('input'),submit=form.querySelector('button'),note=form.querySelector('p[role]');
      let answer=null;
      dialog.onclose=()=>{dialog.remove();resolve(answer);};
      dialog.onkeydown=e=>e.stopPropagation();
      form.querySelector('button[type=button]').onclick=()=>dialog.close();
      form.onsubmit=async e=>{
        e.preventDefault();
        if(submit.disabled)return;
        submit.disabled=true;
        const result=await window.__ask('link-text',{addr,username:input.value});
        if(!dialog.open)return;
        if(!result.text){
          note.textContent=result.err || 'Please try again.';
          submit.disabled=false;input.focus();return;
        }
        answer=result;dialog.close();
      };
      dialog.showModal();
      input.focus();
    });
  }
  window.__wallet = {
    names: () => {
      look();
      return [...found.keys()];
    },
    async link(name, code) {
      try {
        const c = await connect(name);
        if (!c) return { err: 'The wallet shared no account.' };
        try {
          await window.__city.connect();
        } catch (e) {
          return { err: e.message || 'Unable to open the server connection.' };
        }
        if (code) {
          const legacy = await window.__ask('back', { code });
          if (legacy.err) return legacy;
        }
        let t = await window.__ask('link-text',{addr:c.account.address});
        if (t.needsName) t = await chooseUsername(c.account.address);
        if (!t) return {err:'Wallet connection cancelled.'};
        if (t.err) return t;
        const [o] = await c.w.features['solana:signMessage'].signMessage({ account: c.account, message: new TextEncoder().encode(t.text) });
        const a = await window.__ask('link', { addr: c.account.address, username:t.username, sig: hex(o.signature) });
        if (!a.err) try { localStorage.setItem('classic-wallet', name); } catch {}
        return a;
      } catch (e) {
        return { err: why(e) };
      }
    },
    async requestReward(from, text) {
      try {
        if (now?.account.address !== from) await connect(localStorage.getItem('classic-wallet') || '');
        if (now?.account.address !== from) return { err: 'Switch to your linked wallet.' };
        if (!text.startsWith('Rush Harbor reward request\nSolana mainnet\n') || !text.includes('\nRecipient ' + from + '\n'))
          return { err: 'Could not verify the request.' };
        const [result] = await now.w.features['solana:signMessage'].signMessage({
          account: now.account, message: new TextEncoder().encode(text),
        });
        return { sig: hex(result.signature) };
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
        if (!now.w.features['solana:signTransaction']) return { err: 'This wallet cannot sign transactions.' };
        const [o] = await now.w.features['solana:signTransaction'].signTransaction({ account: now.account, transaction: un64(tx) });
        return { tx: b64(o.signedTransaction) };
      } catch (e) {
        return { err: why(e) };
      }
    },
  };
})();
