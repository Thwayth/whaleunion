/** Настройки экрана «Торговля» (CloudStorage + localStorage). */

const prefix = "wu:trade:";

function cloudApi() {
  return typeof window !== "undefined" ? window.Telegram?.WebApp?.CloudStorage : null;
}

function storeGet(key) {
  const full = prefix + key;
  const cloud = cloudApi();
  if (cloud?.getItem) {
    return new Promise((resolve) => {
      try {
        cloud.getItem(full, (err, val) => resolve(err ? null : val || null));
      } catch {
        resolve(null);
      }
    });
  }
  try {
    return Promise.resolve(localStorage.getItem(full));
  } catch {
    return Promise.resolve(null);
  }
}

function storeSet(key, value) {
  const full = prefix + key;
  const cloud = cloudApi();
  if (cloud?.setItem) {
    return new Promise((resolve) => {
      try {
        cloud.setItem(full, value, () => resolve(true));
      } catch {
        resolve(false);
      }
    });
  }
  try {
    localStorage.setItem(full, value);
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}

export async function loadHideTradeTabBar() {
  return (await storeGet("hideTabBar")) === "1";
}

export async function saveHideTradeTabBar(on) {
  await storeSet("hideTabBar", on ? "1" : "0");
}
