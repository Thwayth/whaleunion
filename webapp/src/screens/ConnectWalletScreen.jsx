import { useEffect, useState } from "react";
import { IconAlert, IconCheck, IconCopy, IconEye, IconLock, IconShield, IconWallet } from "../components/Icons";
import WalletCard from "../components/WalletCard";
import { Button, Field, Notice, ScreenHeader, Segmented } from "../components/ui";
import { CHAINS } from "../data/markets";
import { copyText, haptic, hapticSuccess, openExternal } from "../lib/telegram";
import {
  connectInjected,
  connectWalletConnect,
  disconnectWalletSession,
  hasInjectedWallet,
  isWalletConnectConfigured,
  walletDeepLinks,
} from "../lib/wallet";
import { useConnections } from "../state/connection";

const PROMISES = [
  { ok: true, text: "Видим только публичный адрес и баланс" },
  { ok: false, text: "Не создаём и не запрашиваем seed-фразу" },
  { ok: false, text: "Не получаем приватный ключ" },
  { ok: false, text: "Не просим переводить средства на наш адрес" },
];

/** Понятный текст ошибки кошелька. */
function walletError(e) {
  if (e?.code === 4001 || /reject|denied|cancel/i.test(e?.message || "")) return "Подключение отменено в кошельке";
  return e?.message || "Не удалось подключить кошелёк";
}

/** QR + deep-link'и для WalletConnect. */
function WalletConnectPending({ uri, onCancel, notify }) {
  const [qr, setQr] = useState(null);

  useEffect(() => {
    let alive = true;
    import("qrcode")
      .then((m) => (m.default || m).toDataURL(uri, { margin: 1, width: 480, color: { dark: "#0B1120", light: "#FFFFFF" } }))
      .then((url) => alive && setQr(url))
      .catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [uri]);

  return (
    <section className="wu-card p-4 text-center animate-fade-up">
      <div className="text-sm font-semibold text-slate-900">Откройте кошелёк для подтверждения</div>
      <p className="mt-1 text-xs text-slate-400">Отсканируйте QR или выберите кошелёк на этом устройстве</p>

      <div className="mx-auto mt-4 grid aspect-square w-56 place-items-center rounded-2xl bg-white p-3">
        {qr ? (
          <img src={qr} alt="QR-код WalletConnect" className="h-full w-full" />
        ) : (
          <span className="h-full w-full animate-pulse rounded-xl bg-slate-200" />
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        {walletDeepLinks(uri).map((w) => (
          <Button key={w.id} variant="secondary" onClick={() => openExternal(w.url)}>
            {w.name}
          </Button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button
          variant="ghost"
          onClick={async () => {
            if (await copyText(uri)) notify("Ссылка скопирована");
          }}
        >
          <IconCopy size={16} /> Ссылка
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Отмена
        </Button>
      </div>
    </section>
  );
}

/** Только просмотр: пользователь вставляет свой публичный адрес. */
function WatchAddress({ onConnect }) {
  const [address, setAddress] = useState("");
  const [chainId, setChainId] = useState(1);
  const [touched, setTouched] = useState(false);
  const valid = /^0x[a-fA-F0-9]{40}$/.test(address.trim());

  return (
    <section className="wu-card space-y-3 p-4 animate-fade-up" style={{ animationDelay: "160ms" }}>
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <IconEye size={17} className="text-accent-soft" /> Только просмотр по адресу
      </div>
      <Field
        placeholder="0x…"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        value={address}
        onChange={(e) => setAddress(e.target.value.trim())}
        error={touched && !valid ? "Нужен EVM-адрес: 0x и 40 символов" : undefined}
        hint="Публичный адрес вашего кошелька. Его видит любой обозреватель блоков."
        inputClassName="font-mono text-[13px]"
      />
      <Segmented
        value={chainId}
        onChange={setChainId}
        options={[1, 56, 8453].map((id) => ({ id, label: CHAINS[id].name.replace(" Chain", "") }))}
      />
      <Button
        variant="secondary"
        className="w-full"
        onClick={() => {
          setTouched(true);
          if (valid) onConnect({ address: address.trim(), chainId, via: "watch" });
        }}
      >
        Показать баланс
      </Button>
    </section>
  );
}

export default function ConnectWalletScreen({ closeScreen, notify }) {
  const { wallet, connectWallet, disconnectWallet } = useConnections();
  const [busy, setBusy] = useState(false);
  const [uri, setUri] = useState(null);
  const [error, setError] = useState(null);
  const injected = hasInjectedWallet();

  const done = (w) => {
    connectWallet(w);
    setUri(null);
    setBusy(false);
    hapticSuccess();
    notify("Кошелёк подключён — только чтение");
  };

  const viaWalletConnect = async () => {
    haptic("light");
    setError(null);
    setBusy(true);
    try {
      done(await connectWalletConnect({ onUri: setUri }));
    } catch (e) {
      setUri(null);
      setBusy(false);
      setError(walletError(e));
    }
  };

  const viaInjected = async () => {
    haptic("light");
    setError(null);
    setBusy(true);
    try {
      done(await connectInjected());
    } catch (e) {
      setBusy(false);
      setError(walletError(e));
    }
  };

  const cancel = async () => {
    await disconnectWalletSession();
    setUri(null);
    setBusy(false);
  };

  // ---- Уже подключён ----
  if (wallet) {
    return (
      <>
        <ScreenHeader title="Мой кошелёк" subtitle="Только чтение" onBack={closeScreen} />
        <main className="mt-5 space-y-3">
          <WalletCard wallet={wallet} notify={notify} />
          <Notice icon={IconShield} className="animate-fade-up">
            Если позже появятся переводы или обмен, каждую транзакцию вы будете подтверждать сами в своём
            кошельке. Без вашей подписи ничего не произойдёт.
          </Notice>
          <Button
            variant="secondary"
            className="w-full animate-fade-up"
            onClick={async () => {
              await disconnectWalletSession();
              disconnectWallet();
              notify("Кошелёк отключён");
            }}
          >
            Отключить кошелёк
          </Button>
        </main>
      </>
    );
  }

  // ---- Подключение ----
  return (
    <>
      <ScreenHeader title="Подключить кошелёк" subtitle="Ваш кошелёк, только чтение" onBack={closeScreen} />

      <main className="mt-5 space-y-3">
        <section className="wu-card p-4 animate-fade-up">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent-soft">
              <IconWallet size={22} />
            </span>
            <div>
              <div className="text-[15px] font-semibold text-slate-900">Это не депозит</div>
              <div className="text-xs text-slate-400">Средства остаются в вашем кошельке</div>
            </div>
          </div>
          <ul className="mt-4 space-y-2">
            {PROMISES.map((p) => (
              <li key={p.text} className="flex items-center gap-2.5 text-[13px] text-slate-600">
                <span
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${
                    p.ok ? "bg-up/15 text-up" : "bg-slate-500/15 text-slate-400"
                  }`}
                >
                  {p.ok ? <IconCheck size={12} /> : <IconLock size={11} />}
                </span>
                {p.text}
              </li>
            ))}
          </ul>
        </section>

        {uri ? (
          <WalletConnectPending uri={uri} onCancel={cancel} notify={notify} />
        ) : (
          <section className="space-y-2.5 animate-fade-up" style={{ animationDelay: "80ms" }}>
            <Button className="w-full" onClick={viaWalletConnect} disabled={busy || !isWalletConnectConfigured}>
              <IconWallet size={18} /> {busy ? "Подключение…" : "WalletConnect"}
            </Button>
            {!isWalletConnectConfigured && (
              <p className="px-1 text-[11px] text-slate-500">
                WalletConnect включится после добавления Project ID в настройки приложения.
              </p>
            )}

            <Button variant="secondary" className="w-full" onClick={viaInjected} disabled={busy || !injected}>
              Браузерный кошелёк
            </Button>
            {!injected && (
              <p className="px-1 text-[11px] text-slate-500">
                MetaMask, Rabby или Trust в браузере. Здесь расширение не найдено — используйте WalletConnect или просмотр по адресу.
              </p>
            )}
          </section>
        )}

        {error && (
          <Notice tone="warn" icon={IconAlert}>
            {error}
          </Notice>
        )}

        {!uri && <WatchAddress onConnect={done} />}

        <p className="px-1 text-center text-[11px] leading-relaxed text-slate-500">
          WhaleUnion никогда не попросит seed-фразу. Если кто-то просит её от имени WhaleUnion — это мошенники.
        </p>
      </main>
    </>
  );
}
