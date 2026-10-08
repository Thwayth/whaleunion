// Подключение СВОЕГО кошелька пользователя — только для чтения адреса и баланса.
//
// Чего здесь нет и не будет:
//  • генерации seed-фраз и приватных ключей;
//  • запроса подписей или транзакций на этом этапе;
//  • адреса платформы «для пополнения».
// Мы получаем только публичный адрес (как его видит любой обозреватель блоков).

const WC_PROJECT_ID = import.meta.env.VITE_WC_PROJECT_ID || "";

/** Публичные RPC (PublicNode, с CORS) — для чтения баланса адреса. */
const RPC = {
  1: "https://ethereum-rpc.publicnode.com",
  56: "https://bsc-rpc.publicnode.com",
  137: "https://polygon-bor-rpc.publicnode.com",
  42161: "https://arbitrum-one-rpc.publicnode.com",
  8453: "https://base-rpc.publicnode.com",
};

export const SUPPORTED_CHAINS = Object.keys(RPC).map(Number);
export const isWalletConnectConfigured = Boolean(WC_PROJECT_ID);

/** Есть ли кошелёк-расширение / встроенный браузер кошелька (MetaMask, Rabby, Trust). */
export function hasInjectedWallet() {
  return typeof window !== "undefined" && Boolean(window.ethereum);
}

/** Подключение через injected-провайдер: запрашиваем только адрес. */
export async function connectInjected() {
  const eth = window.ethereum;
  if (!eth) throw new Error("Кошелёк не найден в этом браузере");
  const accounts = await eth.request({ method: "eth_requestAccounts" });
  if (!accounts?.length) throw new Error("Кошелёк не вернул адрес");
  const chainHex = await eth.request({ method: "eth_chainId" });
  return { address: accounts[0], chainId: parseInt(chainHex, 16), via: "injected" };
}

let wcProvider = null;

/**
 * Подключение через WalletConnect (мобильные кошельки, в т.ч. из Telegram).
 * onUri(uri) вызывается, когда готова ссылка wc: — по ней строим QR и deep-link.
 */
export async function connectWalletConnect({ onUri }) {
  if (!WC_PROJECT_ID) throw new Error("WalletConnect ещё не настроен (нет Project ID)");

  // Ленивая загрузка: тяжёлая библиотека грузится только по нажатию
  const { EthereumProvider } = await import("@walletconnect/ethereum-provider");

  if (wcProvider) {
    try {
      await wcProvider.disconnect();
    } catch {
      /* ignore */
    }
  }

  wcProvider = await EthereumProvider.init({
    projectId: WC_PROJECT_ID,
    chains: [1],
    optionalChains: SUPPORTED_CHAINS.filter((c) => c !== 1),
    showQrModal: false, // свой интерфейс: QR + кнопки кошельков
    metadata: {
      name: "WhaleUnion",
      description: "Терминал для торговых ботов. Только чтение адреса кошелька.",
      url: window.location.origin,
      icons: [],
    },
  });

  wcProvider.on("display_uri", (uri) => onUri?.(uri));
  await wcProvider.connect();

  const address = wcProvider.accounts?.[0];
  if (!address) throw new Error("Кошелёк не вернул адрес");
  return { address, chainId: Number(wcProvider.chainId) || 1, via: "walletconnect" };
}

/** Разорвать сессию WalletConnect (для injected достаточно забыть адрес). */
export async function disconnectWalletSession() {
  if (!wcProvider) return;
  try {
    await wcProvider.disconnect();
  } catch {
    /* ignore */
  }
  wcProvider = null;
}

/** Нативный баланс адреса (ETH/BNB/POL) через публичный RPC. Возвращает число монет. */
export async function getNativeBalance(address, chainId) {
  const url = RPC[chainId];
  if (!url) throw new Error("Сеть пока не поддерживается");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getBalance", params: [address, "latest"] }),
  });
  if (!res.ok) throw new Error(`RPC ответил ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || "Ошибка RPC");
  // wei -> монеты; точности Number хватает для отображения
  return Number(BigInt(json.result)) / 1e18;
}

/** Deep-link'и мобильных кошельков для wc:-ссылки. */
export function walletDeepLinks(uri) {
  const enc = encodeURIComponent(uri);
  return [
    { id: "metamask", name: "MetaMask", url: `https://metamask.app.link/wc?uri=${enc}` },
    { id: "trust", name: "Trust Wallet", url: `https://link.trustwallet.com/wc?uri=${enc}` },
  ];
}
