window.__ModuleLoader__.load({
	id: "dsh-petit-planet",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);

// src/client/api.ts
var BASE = "/petit-planet/api";
var catalogCache = null;
var flowersCache = null;
var fishingCache = null;
var moneyCache = null;
var starseaCache = null;
async function call(path, init) {
  try {
    const response = await fetch(`${BASE}/${path}`, {
      credentials: "same-origin",
      headers: init?.body === void 0 ? void 0 : { "content-type": "application/json" },
      ...init
    });
    if (!response.ok) {
      return { ok: false, error: { kind: "server", message: `\u8BF7\u6C42\u5931\u8D25\uFF08${response.status}\uFF09`, status: response.status } };
    }
    return await response.json();
  } catch {
    return { ok: false, error: { kind: "network", message: "\u65E0\u6CD5\u8FDE\u63A5\u5230\u63D2\u4EF6\u670D\u52A1" } };
  }
}
async function fetchCatalog(force = false) {
  const headers = {};
  if (!force && catalogCache !== null && catalogCache.etag !== "") {
    headers["if-none-match"] = catalogCache.etag;
  }
  try {
    const response = await fetch(`${BASE}/catalog`, {
      credentials: "same-origin",
      headers,
      cache: force ? "no-store" : "default"
    });
    if (response.status === 304 && catalogCache !== null) {
      return { ok: true, catalog: catalogCache.catalog };
    }
    if (!response.ok) {
      return { ok: false, error: { kind: "server", message: `\u8BF7\u6C42\u5931\u8D25\uFF08${response.status}\uFF09`, status: response.status } };
    }
    const body = await response.json();
    if (!body.ok || body.catalog === void 0) {
      return { ok: false, error: body.error ?? { kind: "server", message: "\u56FE\u9274\u6570\u636E\u683C\u5F0F\u5F02\u5E38" } };
    }
    catalogCache = { etag: response.headers.get("etag") ?? "", catalog: body.catalog };
    return { ok: true, catalog: body.catalog };
  } catch {
    return { ok: false, error: { kind: "network", message: "\u65E0\u6CD5\u8FDE\u63A5\u5230\u63D2\u4EF6\u670D\u52A1" } };
  }
}
async function fetchFlowers(force = false) {
  const headers = {};
  if (!force && flowersCache !== null && flowersCache.etag !== "") {
    headers["if-none-match"] = flowersCache.etag;
  }
  try {
    const response = await fetch(`${BASE}/flowers`, {
      credentials: "same-origin",
      headers,
      cache: force ? "no-store" : "default"
    });
    if (response.status === 304 && flowersCache !== null) {
      return { ok: true, flowers: flowersCache.flowers };
    }
    if (!response.ok) {
      return { ok: false, error: { kind: "server", message: `\u8BF7\u6C42\u5931\u8D25\uFF08${response.status}\uFF09`, status: response.status } };
    }
    const body = await response.json();
    if (!body.ok || body.flowers === void 0) {
      return { ok: false, error: body.error ?? { kind: "server", message: "\u82B1\u5349\u6570\u636E\u683C\u5F0F\u5F02\u5E38" } };
    }
    flowersCache = { etag: response.headers.get("etag") ?? "", flowers: body.flowers };
    return { ok: true, flowers: body.flowers };
  } catch {
    return { ok: false, error: { kind: "network", message: "\u65E0\u6CD5\u8FDE\u63A5\u5230\u63D2\u4EF6\u670D\u52A1" } };
  }
}
async function fetchFishing(force = false) {
  const headers = {};
  if (!force && fishingCache !== null && fishingCache.etag !== "") {
    headers["if-none-match"] = fishingCache.etag;
  }
  try {
    const response = await fetch(`${BASE}/fishing`, {
      credentials: "same-origin",
      headers,
      cache: force ? "no-store" : "default"
    });
    if (response.status === 304 && fishingCache !== null) {
      return { ok: true, fishing: fishingCache.fishing };
    }
    if (!response.ok) {
      return { ok: false, error: { kind: "server", message: `\u8BF7\u6C42\u5931\u8D25\uFF08${response.status}\uFF09`, status: response.status } };
    }
    const body = await response.json();
    if (!body.ok || body.fishing === void 0) {
      return { ok: false, error: body.error ?? { kind: "server", message: "\u9493\u9C7C\u6570\u636E\u683C\u5F0F\u5F02\u5E38" } };
    }
    fishingCache = { etag: response.headers.get("etag") ?? "", fishing: body.fishing };
    return { ok: true, fishing: body.fishing };
  } catch {
    return { ok: false, error: { kind: "network", message: "\u65E0\u6CD5\u8FDE\u63A5\u5230\u63D2\u4EF6\u670D\u52A1" } };
  }
}
async function fetchMoney(force = false) {
  const headers = {};
  if (!force && moneyCache !== null && moneyCache.etag !== "") {
    headers["if-none-match"] = moneyCache.etag;
  }
  try {
    const response = await fetch(`${BASE}/money`, {
      credentials: "same-origin",
      headers,
      cache: force ? "no-store" : "default"
    });
    if (response.status === 304 && moneyCache !== null) {
      return { ok: true, money: moneyCache.money };
    }
    if (!response.ok) {
      return { ok: false, error: { kind: "server", message: `\u8BF7\u6C42\u5931\u8D25\uFF08${response.status}\uFF09`, status: response.status } };
    }
    const body = await response.json();
    if (!body.ok || !body.money) {
      return { ok: false, error: body.error ?? { kind: "server", message: "\u8D5A\u5927\u94B1\u6570\u636E\u683C\u5F0F\u5F02\u5E38" } };
    }
    moneyCache = { etag: response.headers.get("etag") ?? "", money: body.money };
    return { ok: true, money: body.money };
  } catch {
    return { ok: false, error: { kind: "network", message: "\u65E0\u6CD5\u8FDE\u63A5\u5230\u63D2\u4EF6\u670D\u52A1" } };
  }
}
async function fetchStarsea(force = false) {
  const headers = {};
  if (!force && starseaCache !== null && starseaCache.etag !== "") {
    headers["if-none-match"] = starseaCache.etag;
  }
  try {
    const response = await fetch(`${BASE}/starsea`, {
      credentials: "same-origin",
      headers,
      cache: force ? "no-store" : "default"
    });
    if (response.status === 304 && starseaCache !== null) {
      return { ok: true, starsea: starseaCache.starsea };
    }
    if (!response.ok) {
      return { ok: false, error: { kind: "server", message: `\u8BF7\u6C42\u5931\u8D25\uFF08${response.status}\uFF09`, status: response.status } };
    }
    const body = await response.json();
    if (!body.ok || !body.starsea) {
      return { ok: false, error: body.error ?? { kind: "server", message: "\u661F\u6D77\u65C5\u884C\u6570\u636E\u683C\u5F0F\u5F02\u5E38" } };
    }
    starseaCache = { etag: response.headers.get("etag") ?? "", starsea: body.starsea };
    return { ok: true, starsea: body.starsea };
  } catch {
    return { ok: false, error: { kind: "network", message: "\u65E0\u6CD5\u8FDE\u63A5\u5230\u63D2\u4EF6\u670D\u52A1" } };
  }
}
var api = {
  state: () => call("state"),
  qrCreate: () => call("qr/create", { method: "POST" }),
  qrPoll: (ticket) => call(`qr/poll?ticket=${encodeURIComponent(ticket)}`),
  bindCookie: (cookie) => call("binding/cookie", { method: "POST", body: JSON.stringify({ cookie }) }),
  logout: () => call("binding/logout", { method: "POST" }),
  archive: () => call("archive"),
  catalog: (force = false) => fetchCatalog(force),
  flowers: (force = false) => fetchFlowers(force),
  fishing: (force = false) => fetchFishing(force),
  money: (force = false) => fetchMoney(force),
  starsea: (force = false) => fetchStarsea(force),
  assistantState: () => call("assistant/state"),
  assistantRetry: () => call("assistant/retry", { method: "POST", body: JSON.stringify({}) }),
  assistantSetIconMode: (mode) => call("assistant/icon-mode", {
    method: "POST",
    body: JSON.stringify({ mode })
  })
};

// src/client/assets.ts
var ICON_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADgAAAA4CAYAAACohjseAAAKMWlDQ1BJQ0MgUHJvZmlsZQAAeJydlndUU9kWh8+9N71QkhCKlNBraFICSA29SJEuKjEJEErAkAAiNkRUcERRkaYIMijggKNDkbEiioUBUbHrBBlE1HFwFBuWSWStGd+8ee/Nm98f935rn73P3Wfvfda6AJD8gwXCTFgJgAyhWBTh58WIjYtnYAcBDPAAA2wA4HCzs0IW+EYCmQJ82IxsmRP4F726DiD5+yrTP4zBAP+flLlZIjEAUJiM5/L42VwZF8k4PVecJbdPyZi2NE3OMErOIlmCMlaTc/IsW3z2mWUPOfMyhDwZy3PO4mXw5Nwn4405Er6MkWAZF+cI+LkyviZjg3RJhkDGb+SxGXxONgAoktwu5nNTZGwtY5IoMoIt43kA4EjJX/DSL1jMzxPLD8XOzFouEiSniBkmXFOGjZMTi+HPz03ni8XMMA43jSPiMdiZGVkc4XIAZs/8WRR5bRmyIjvYODk4MG0tbb4o1H9d/JuS93aWXoR/7hlEH/jD9ld+mQ0AsKZltdn6h21pFQBd6wFQu/2HzWAvAIqyvnUOfXEeunxeUsTiLGcrq9zcXEsBn2spL+jv+p8Of0NffM9Svt3v5WF485M4knQxQ143bmZ6pkTEyM7icPkM5p+H+B8H/nUeFhH8JL6IL5RFRMumTCBMlrVbyBOIBZlChkD4n5r4D8P+pNm5lona+BHQllgCpSEaQH4eACgqESAJe2Qr0O99C8ZHA/nNi9GZmJ37z4L+fVe4TP7IFiR/jmNHRDK4ElHO7Jr8WgI0IABFQAPqQBvoAxPABLbAEbgAD+ADAkEoiARxYDHgghSQAUQgFxSAtaAYlIKtYCeoBnWgETSDNnAYdIFj4DQ4By6By2AE3AFSMA6egCnwCsxAEISFyBAVUod0IEPIHLKFWJAb5AMFQxFQHJQIJUNCSAIVQOugUqgcqobqoWboW+godBq6AA1Dt6BRaBL6FXoHIzAJpsFasBFsBbNgTzgIjoQXwcnwMjgfLoK3wJVwA3wQ7oRPw5fgEVgKP4GnEYAQETqiizARFsJGQpF4JAkRIauQEqQCaUDakB6kH7mKSJGnyFsUBkVFMVBMlAvKHxWF4qKWoVahNqOqUQdQnag+1FXUKGoK9RFNRmuizdHO6AB0LDoZnYsuRlegm9Ad6LPoEfQ4+hUGg6FjjDGOGH9MHCYVswKzGbMb0445hRnGjGGmsVisOtYc64oNxXKwYmwxtgp7EHsSewU7jn2DI+J0cLY4X1w8TogrxFXgWnAncFdwE7gZvBLeEO+MD8Xz8MvxZfhGfA9+CD+OnyEoE4wJroRIQiphLaGS0EY4S7hLeEEkEvWITsRwooC4hlhJPEQ8TxwlviVRSGYkNimBJCFtIe0nnSLdIr0gk8lGZA9yPFlM3kJuJp8h3ye/UaAqWCoEKPAUVivUKHQqXFF4pohXNFT0VFysmK9YoXhEcUjxqRJeyUiJrcRRWqVUo3RU6YbStDJV2UY5VDlDebNyi/IF5UcULMWI4kPhUYoo+yhnKGNUhKpPZVO51HXURupZ6jgNQzOmBdBSaaW0b2iDtCkVioqdSrRKnkqNynEVKR2hG9ED6On0Mvph+nX6O1UtVU9Vvuom1TbVK6qv1eaoeajx1UrU2tVG1N6pM9R91NPUt6l3qd/TQGmYaYRr5Grs0Tir8XQObY7LHO6ckjmH59zWhDXNNCM0V2ju0xzQnNbS1vLTytKq0jqj9VSbru2hnaq9Q/uE9qQOVcdNR6CzQ+ekzmOGCsOTkc6oZPQxpnQ1df11Jbr1uoO6M3rGelF6hXrtevf0Cfos/ST9Hfq9+lMGOgYhBgUGrQa3DfGGLMMUw12G/YavjYyNYow2GHUZPTJWMw4wzjduNb5rQjZxN1lm0mByzRRjyjJNM91tetkMNrM3SzGrMRsyh80dzAXmu82HLdAWThZCiwaLG0wS05OZw2xljlrSLYMtCy27LJ9ZGVjFW22z6rf6aG1vnW7daH3HhmITaFNo02Pzq62ZLde2xvbaXPJc37mr53bPfW5nbse322N3055qH2K/wb7X/oODo4PIoc1h0tHAMdGx1vEGi8YKY21mnXdCO3k5rXY65vTW2cFZ7HzY+RcXpkuaS4vLo3nG8/jzGueNueq5clzrXaVuDLdEt71uUnddd457g/sDD30PnkeTx4SnqWeq50HPZ17WXiKvDq/XbGf2SvYpb8Tbz7vEe9CH4hPlU+1z31fPN9m31XfKz95vhd8pf7R/kP82/xsBWgHcgOaAqUDHwJWBfUGkoAVB1UEPgs2CRcE9IXBIYMj2kLvzDecL53eFgtCA0O2h98KMw5aFfR+OCQ8Lrwl/GGETURDRv4C6YMmClgWvIr0iyyLvRJlESaJ6oxWjE6Kbo1/HeMeUx0hjrWJXxl6K04gTxHXHY+Oj45vipxf6LNy5cDzBPqE44foi40V5iy4s1licvvj4EsUlnCVHEtGJMYktie85oZwGzvTSgKW1S6e4bO4u7hOeB28Hb5Lvyi/nTyS5JpUnPUp2Td6ePJninlKR8lTAFlQLnqf6p9alvk4LTduf9ik9Jr09A5eRmHFUSBGmCfsytTPzMoezzLOKs6TLnJftXDYlChI1ZUPZi7K7xTTZz9SAxESyXjKa45ZTk/MmNzr3SJ5ynjBvYLnZ8k3LJ/J9879egVrBXdFboFuwtmB0pefK+lXQqqWrelfrry5aPb7Gb82BtYS1aWt/KLQuLC98uS5mXU+RVtGaorH1futbixWKRcU3NrhsqNuI2ijYOLhp7qaqTR9LeCUXS61LK0rfb+ZuvviVzVeVX33akrRlsMyhbM9WzFbh1uvb3LcdKFcuzy8f2x6yvXMHY0fJjpc7l+y8UGFXUbeLsEuyS1oZXNldZVC1tep9dUr1SI1XTXutZu2m2te7ebuv7PHY01anVVda926vYO/Ner/6zgajhop9mH05+x42Rjf2f836urlJo6m06cN+4X7pgYgDfc2Ozc0tmi1lrXCrpHXyYMLBy994f9Pdxmyrb6e3lx4ChySHHn+b+O31w0GHe4+wjrR9Z/hdbQe1o6QT6lzeOdWV0iXtjusePhp4tLfHpafje8vv9x/TPVZzXOV42QnCiaITn07mn5w+lXXq6enk02O9S3rvnIk9c60vvG/wbNDZ8+d8z53p9+w/ed71/LELzheOXmRd7LrkcKlzwH6g4wf7HzoGHQY7hxyHui87Xe4Znjd84or7ldNXva+euxZw7dLI/JHh61HXb95IuCG9ybv56Fb6ree3c27P3FlzF3235J7SvYr7mvcbfjT9sV3qID0+6j068GDBgztj3LEnP2X/9H686CH5YcWEzkTzI9tHxyZ9Jy8/Xvh4/EnWk5mnxT8r/1z7zOTZd794/DIwFTs1/lz0/NOvm1+ov9j/0u5l73TY9P1XGa9mXpe8UX9z4C3rbf+7mHcTM7nvse8rP5h+6PkY9PHup4xPn34D94Tz+6TMXDkAABx6SURBVHictZsHeFVVtsd/+5xze0kjhJAGoRs6GARERFFAQYoGxs6MYxnF0Sk6Tx1F7I7jG9vYy/PNOIoRFR1UxJGmIyJIE6mhpPfc3Nx7c+89Zb/v3ATFseH4Zn9fvgvJyT77v9da/7XWf+8IfsSQUiqAIoQwjnxv8sWz08PkjNEc2nihqaMsZH8hyAU1IBTV7XKohOKJ+MCiPh0zki11/kTL/nBj8xZPduFHF9x1/2YhROio+TXAEkJY/+4atX8PGAJetoGZ9gJk8/nBpOgzzZnpmnvJf+2etO6gld8z6ECigmkiAYGCQ4GmSIy8Pn3c8x0Rd+nk07ILR5QMb29qnic1J5CsNs3oekURr0FspRAi3A1U7QYq/+MApXxZFWK+CfNNKWUf4FIr9sSFTvVQAbhxO8EwLaRpmslEJw6nQ2hOpzAtKUIGlPQrZmjzYfpPGiv7jJ9sL1hmFPWwp1Yhmq8ovnOBc0GpkjLxF4g9JYQ4dARo96b+RwCKLnecbx5cPTu9cGSv68zYI4tU74lBxWolHjZMd68YRTmKktxiCFWx1KRUaW7W0RNRFIfC/HGDOV2NUThjBvknTBdV2z4S8foPiXZ0kDNkBtlDTpCKDFmKUEBxFYDzRixzkZSdj0D8Ptt9u0HaLntM1rQXfSxDEYpiaaokmXxwHsnm+1CVYhnuwNBjBkpQBVU4AhofbW5lzs31eDKDpJthJo9wM/o4P73TTNo3qExfdCfezEy2v3onWz99nhoGM7RvHoe3vs8p06+l5MxfgBWyXdoGYKKoGvgA/QCGfp1w+F4VQmDdcosiliz53ti0SeJ7Rplqz3eRZblnTD3u8Z/97JVllVXRYuKWoZsuqWg9NEVRhaKA2aEzbmwPxvbSObN/J/94dAAP3lDMxWV9yXeGyRl6Kv7MTOo2vMb7/3yZ6z8/iw3WLDLG3cxDDXO579kn0ev3IhQvEikQQsMyJVa7AVYxmneZmYg8flLhLW6x5DZLvlym/lgL2hOY4C70DRxWbmbllbrq95nbVkwVhYVpitGpoyhfTiElKKogkrQI+jWwIB7R0QJO9m09DJzN4AkzWf/0L7h6tYk7oxg9Wk+ooxN/Wg9qK/by1pKFlJ48E8sIoahfrt+yTEtR/bK5qkbdvuz+jadk/qNMXLyrUr58jirml5s/3IJlqd0xfYOmDus5Zc76XseXliYjYWP2iW61aEiOokeSiH/ZHvv/9ob7NUGiQyce1bGJT3M4MHWdmgOV2O7VGPViql58LonL5adXViY+jxO3y4E/x+YtvWuyr8ytKNLS1aRpGS3xrNK6HsPXy03aMDH/FVOm6PoHACyzwZWXmz6fb6jwi1VxK1oYa24w0rw+rbk5YScGbB7QPC5Mw8SyZMp60s4fAhSfA1e2F3dPH64sP6aVZOdGwbCTZqcc4oRpC3E0VtIct9A8XnSHlz2f7+KSKWM4bshxWGYMxfb5rwAUIBP07tNHGzFjvvFZQ+9C/IWrEiu9Q4XAlC9/M8ivsejixShLlpSbc0sz81cddr5tKmYO0bAZTro0o7We9zZ9xqebWhk9JovK3VUUlhRAZxJ0y6YiDCn5aHMThw61kExaFOYHKQokyEorIqcoHyMRwu/Uefi3V3D/8tVUN4TICnhYdNW5XHzODCwjjB3QUlqpjbOBHQErFA0p2xk4Yoi27b2AaeiuHC2359vRbf7xYsSOailtlrcD41sA2gaYPx8hpXSdNa349c4Gd35BQZFhRiNaZ7wTKz0dq3AoV177JsPHDmLdboWFU6opm1lA0K9goRFrj7Pgso9JjJmbikNjTQe+yH4W5h9kzKfl7Fi1nEB2HrnZubz2wC00NLSy/cWnyYw20BY2yAimAxHAi5oClsQyO1MgbdBC8VCzfx+K2qkKIQ3F5c13JZXX5d7+EykfZUhZbu+J/EaAa26drJaXrzV2b7v20cNh/5is4oFGw7aPNcMbIDuvD4rXR1vlAT7+qJqmgqnkT5/EMzu28ZebD+Nw2AkeegTAnZtNVgZk9c5Aih50UMKT2/7JsLWfMOmyB/FmZLGj/E5a9m/C9PUjGClHa4/x/vXl5E29jNGzZnLfQw/TpsMV88+gf/9+WFbE3vkU761dtowTJlejOk0t2ek2nD0dY6xW7SF1fvnlcvVkDdZ+UTqKf61QpHz6rPfe+efy02cvNXqPGKV503pwaPsn6EJDeH3Ig7twuFyc8NvbEYogavpQnE4cik06Ku3xJD38bmob6vC7nbg1BdXtprnqMI+fPpqTJsaRZi+aw0EiTbU0ttQyMu01XNnFJGsP887Dn6DO+gN9J57Evc+9xJubdvPAVedxUdmsLvdV/bz7wusMHfgceRmHMaw0EKahBZ2aEbFmOwb88w0p7dTWxazal7XlTrn3rfOD0PrndR8ckkLVlMFTZ6MGMsgZUUrj51uItTSiFhTQc+hYhKoR7ZQMymsg1KHSEvEQS8QYWpjLE5efx6uf7OCZ1RtImklUBKbqoyVUidxbjqXn0Ok6D50gadZeHKYDq6odZ06A9GknUTJ7Plk5mTz/x9u44b8f5ZI//S/FBblMLB2ZSo0OzU1H1AU5TkjabiwUSxdSqMqf5d7SNVAeSfGdINUNsGbNYlWIJVbB8NzfgSN/585as8+0nyia20ekrhqHP0jhpNMYNOs8+k0/B09WzxTtJwyNP5Rt5uJTWok4euP2uFhcdiZBj8XCyaVcO2MyLZE4mmng7JHFis01iOAFqIMXkmiuIJg/EKxmlIAbJSPJhg21ZJ98P+npGqHqzzCNJHcuWkj/dC9PLl2BUFx0tDZwcPc28nOSSFOzSyxUO1iTlqlmaPmW4vidTTRr1kxOsaom5WIFbjWlLMnT27ZdY8RaLcOVo2bm9CfR0YbqcpPsaEeG7dSgdEWvqqXyW8BlcPXys9m3aRNVmx8hbcI0Pq0PMTg/A6jBlAmEZW+jIENV2eTuye9fasMb3c2UUWkM6FvIZ+uGk9jxChHy8Y54AHfdJrZt3IqvZ29qjfcYctaVPPKbS3D7nNTs384bf32PSSP34m/5GCOvBEU17ayFhVStsG7hkNfIPSMeZeDaWptVj/Rz8s2n/nqVIyPH194UtQ61+YTX68IyZCqwhaKiaFoKoP0pLROH24slDda8tJzk5jWcXOhiWOtObrj6Sm56+Ak+rAzz5KoN+AIBGsMxmlpaULNyeFGkcZvRh8fW1GDseZcp51+K5/jHKZn/F4LRncQ6Qoy4+G4GzfwV7dV7qN+1kVNPnUIgnmTda08w55R1DM1YQSKio1gJpKKgOsERFEJzYWm9nD4rkHZVF5NO7qqzpJT+xxfN2j//+pKeb6/cyeKlblE8YTLxcCgVa7YjpyyX+i0Lly9AY10tjt0buee3VzKqdAyHqg+iRMOp3Xz+5RX8bVcTPU88jYxII78e3gOP283DH+2mKDONXJ/G0loY2VbB9TNLOG7UYNobqgk1tjJoiA+9ZhXahMdo3bmZYNBFSB3IW//7MBfPehfZsIOklpMCR2EfHBlBDoZibK9LkO4yZVHQoI9faaQop78QayNH0sS07JKxOSfOesFUiyepPUqKaWhrx6+pqDY126kzVTpZOJxuWppbyarcyt9fL+edd1dx1x33MeWUKSy67XaCDsGlZ8/mCp9GOLqXU0f0Y+5FlwJORgxYS4+CPnj8QXKee4abdhbx6bJ99F55iOSOjym/5zow38OhtaJX7uJ//vo2zW37cRjZnDqvkMqOPPI9URS9zS7F0VRBVOjctbYTM5CPSxjCaehmsas2R33ro2nAMmFTzQsPL37xrje3LggMPdmMmwnNE21kVE8Pe6IaEanhECJVmiVMEL4sGta8wFtPPcLy5X/nxkceY9TCG7hi9kzufnM1ejJG5MNXOLPIRV7hEO64ZbGNDbvAUNUgEMfCw6HdW2k4uJ+YYXDb5nrqlQBTajdRNrmEmuYWXvuomnVRC1dGNpk+FZHUSYa8/G3hIUb7y4mZAbyjBvP+7lZerezNwLwgplRJStPwpGepjbWhpXfNWHquXbUEP1//1u7bX34vd3WzKufkC3HTTxeQn9ODebc9xmHDi9+hYFe0cTXAef1W0XKgF6UnncU51/6GfpfeyXjxIaXu3eSn+1jVVMh7yXE0L7uHIp+L1e+uJuAVqbhN5aOUJ9hthwtbAQCD+x+4n4dqXeT4nUTr67FcXjyZ6aQ71FS3Ykp7e5Ls2LCHxRNauebUlZghE3VwLk9ud1KvDcLvMjFMiUPVJIouMgM96lSPY7AWj0fGHjfpjNxnBh4n73rgYbHo5wvp1W8Yph4lze0g2aajOhSq213cu+AAHy3dgLv4Bpa/8QrOE87mprx3uKj/PtCywZScNfBjbtmhcaeriJ6tu/G4XCDj3bXkkQLaBpzEkp2geDm+XxETa7ewS88jq3cvVCRGMk6400TRE8Q6Okgm48iWdib010nEwlR1OPFs3UlrUxFpx2Ugkm24nC4cmkNY0rK3MlcP62MVYXZOtCwTb04v64677yKnuBjDaEV1eDl99CAibc10Wi4GZkWZ27eWFetUGip3sj8EM/q2c9HASsxkHkaHJBlVMPRe/HRwPdahXZwwbgKa6sAyjW7LfbU7UBUNhSQnzVrA84suYAQtdOgGkViMqGGR7vfS3JkgEm6nuSVMaY5grxLit5/n8Rf1ZJ4ypqOnD8KrmfjcAbwuDy7NgdfpsQIBLw6nc6ISjzaNSjWtZgJLJrtiJVW1xzh71iwmDyxk+95KYtEImqrTr18Oy1auZ3/FHgYHYuAMYHZ2IqRA02NoeU7eWb8b0VjPNb/+VXdv9y1tp1Aw4hESNmn0LKS310F7NE7Q7eDZK+aw7NqL+PnUEykYNRpfW5h5Z2SwIlFHZt/R9C0qoG/fARQWD0BD4HA40FQVVVVTjbJdNiqKMkoJZBX1SzXtQnyxjK7ey8TldfHo73/J78+bSlLm88bmDP64yINDb6f+8wMse3MPTXEdZx8fag9QBh7H86sS3P9YBU8/8yjDh43EMqNf6+2+0sGg4HKkE9qzjf1Rk6Tm57fzxjOyUMGjdHDjnNMYlZuNGFDM7s90RvYeRF3jfvZVVhCOtOFUVFxOZ1eOtutlNLsLEXarhaL0E1K2N0qpZQtp2hXpV/wo1cCmFudPWbexNUavxOscqljNXY9tYumKejKCXk47KRvV6GBnrZPJJadyy3234wykIc32o+Lu68MODUVNZ9fuvSxdtpS6qj28vredUyaN4883/JRMdxYb99Xxs8depGd+DjUbtnPFeA/hE7ZRV9VGpi8tFXeFvYrxai4MNZayntmpSKdLFYZhNQnTjMUVxaa0hK3zfE2jsUFalk3xCtgakPSi2EK2vpHD/7idjVvrqKjpIK3XAAoHlrFh6XLOWvQrSkYPxuX1pmqlL33j6+Ceeuop/nDnzUw4eQI+N0wqHcenn1exYvtBpl16LfuqaqhrasI0PHgyHRhbtnP5GRkkRx9k/6Ea/KoLVWmlsO8QCozxxDsNEln7ZSLhFqZpJMSGlW/I4qHDyc7tCfLrWsiXrtTddggLyy5thA9FhkC3GVQDdSzljzxM9OVf0tCuMOO5nQwfPRjoQFqpSuELojFNE1ULsmrVKk4/fTp9p13Axjf+wrm//h2fv/c6j9/9X+i6TtlND1Fy2mzSe+bSK9hGVYsfNSOd9k1bmNEnwOgLk2xu2kFtdBTT8vL563X/QNOc/Oa5ibSEPibgyUGEW2qkaSZJz87pAnisUqk0sYQTSzoQwsHBiipeP7+EOeMtwgTZ6Z2KN28sU8vmktYzJ5XvpGWkPMJ+h265GDlmPIZb5cpfTqSHpfNo9QjCnQYVT9/Grg9e4YXnX+DmO17gp4/fwrM/X8k5fzqF/TUu3Jkudr+ynGvPKKCzKJv6qgHU7VjLuvYOCht3c+4fX2BDyy6GZ61DJOPN8WS0xeVL721X1scqBH9hV2kmEVoP/rbk9wyTf2Pg1LG47BLKaGflW9uhcAmnnrsQvbOJHrmZqXLPliM+/Xg9U6dN56O/nsigHAWinXxSa7Ho0EUc2rKRM/yN3H7L1Yz7yRKKZ51PrruBuo40ErE4jYcP07DqJeJqkPxBo2hv3EUyt5hsXxB97TJ+unynNDOLRXvt3oTicHnCnmDvlEV+6LCNITQ/dZX1uPS1DJs7BlfSQEbj+Ew/8+ZPwh99ibcfmMezN15EbU2cgxU1RCJRSgYNpWxCPsU5fsyQB8PI4fh+Hi7MWI/sNYjPDrTidKbTt5ePzkiMvQ3pGLqONyOD6J7NxCNR3Pm5JHyC4KCxBNxe9MYafAX9GdK0lSlbnmBB7cqwrRzXKZonGyvW5Ts/BKBli0Bu9ny8hsF9Y8iYQJoGiqogTR1aDE6faNefOjVhwYpb5hE6UIFn4Agy8kehWxI71QuRxBQmVtLDuB4hnKokbkqSuhcH0GnppHssdFtpsUzioWacA4ZiGRZOXSdudNBxeB/JxnqCwiK7brc85ecXiUS0pU7RE9GKrtrwhx9NHckAocPrKczzIRJWCpw9bEKxyVNGJbJDIy8zm7LpOjP7VpJW8SaVzWE+C6nELBMTgWEqqSLDVJxE2sP08Nvs6KQubOF2uTFsWdKydUEFX3YuyWgkRW5RzU/LwQrUA7sY7rH4xYxTmPHL66Sr5SGC9Q9W2BliS0qhN78Qoo7NeimdXqO1pQOnPEwgELSPzL72nA1SaCDbowQKCokIQbxwHjc8eC+Z3gSPvl6J2t+Ly2Mh1BZeah5C+wfvccl5Zby/dh1hVxCXw9HlLbYvdMYYePoc0r0elPpKTmjdzr0zx/PBitf4eMc27ln6CjgEUgYxXQO2aKrL8WFK4FYzFKStR3ZR+rENlUS0nY5QM7hywfbybxHRpRSoziSHwtkc/5vFIA3uuKqIUy/5DLu5Ky0tYmX1ePZUwAUT+lLUdzAXXreYvifPIhkNd9UgdmuaTKZUvJHnX0H96rcoCCa47JbbSc/u1dWKWR1YUihqv5tRUT9UwL/Jqr21jshrwpJq9wq/31tTkpWZILewF/6iudQdbkB4HN1p4OgHScWKkuFl17YDWKW/ZuQJw1NpYuy4aTxyfZDr763m5Mt2cfcfl5PdspOSktFcc9kCTjtjKLGkgrCMrhwsra7DnmQCMxKmeMEllEfSeHP58lRuTcQ77IiWmuoXAr0OWjYpQihhJbZ1LR0PSiovNaUtBaTUxGMJSdvSJv2OP4NDtUaqsT0an7QkZtJC8XtpaK1l7a4hzPzFr1IlnKbGMTIv58LzLmDl//RnVF4IwnFeeXcLN/zu99xwVT7ZPQO0h2KpA5SUuGKff9g1JgpmUqezroZch0Vp6VjsgyiXOxPdcpp765rlxt2H1wrRI2xHh92TvYKI/USmzRP22Zwtlx+7m9pvNVDtc8pU3uhahK3lCL+K6lJpaqnj9XeCzL72AXx+M5WRhDTRvE7MwiWcvmAOkwbcyGvvV1HZ7KTszOPIyXNzx38r5HjtRlajraOToNeFZp9DSonb46GtuYVBQReDhg4jaRg88sb7vPj+B6ItaYq29vZX7NVpqRVVvrjSGv1ugxo8radltkmhaMeIzo5Xjfr92ykIxkG6EJaJ8Dvo7Gxl7452mmMWh+oGMvPqB8ktDCDNzpRK17U3JqoIYbpG4Bn2KOf1LifevIV1B1u57t1iEpYDS08SD4W4ZnQ6b1YlaLPcqeM5Uzip+fB1Hn/wNiI6lN36JzbuOyB9Po/i0bSGn5w0dOWjL6d0UUsTQkSkPO1ZkDcoKMYxn90Le6FRhkyczgfPvkxeYTUOl5d9B2v59OBwiscuIMsTZPwlQ/H61a+C+8LFVVTCWIHeWIHrafW2sfTtFXyw9xMyPA0UpLv55fwTmT5rCtZDf+ahTa0YPjd71i/nvsvmMm7SyVx4z8Ns3H+Qfr1zTEN1aPFIx7OPLloUmbx4sWZrMjaRS9jTG6v3HhThwTRt0rKr4+93UMtAqBmsWfoctdvKye1bSETP55SLb8Ln61LiIJbSZL6pqzhqoq5nU1qNl4rqSjpamxlRnIfw56B31vDp+lXMfXA9Zu0+7r1iJgsvv56GUIgTf307bqdD2vquhE5VKoO2PXFXLYsXC9t6lly9WhNTBtVIs+1BSL8R7AsfyjFZMXVmZ3Uwcc45JM44D6fbidMuP4hgGTYokepQvhNc10Qp8ugqyEP0y+8J+XkpEgu3VaPEq2hqaqO9tQWjsZbS409M/Vos2oFLsU+2TNPt82tGLPbgtqfuqZk8ebG2dskS44jwa38KaPFjOnciHHnIhC18K6ldTZFH6hbJdyywm+ZSz3flvX/VYX7IsGUj26q2S+uJuJ1raG0MUVVZSXVdPVoixoTps0jLzOGxFe9Zdy97R+QGAzXhULhkf//MCEuWpO7gpFbcfYNI2LSKNK5CcXf7lu29AVDSuz6/K3VI2eVlXbe7fhQ4e9hHtYpin0uB0+3F6U2nV58BHH/SNOYuuJiSkaNorDqIpjlwS2G1NbQIt9d31f4XHg6Xff75kd3+kkzsG0RSrtaEyHxDmq1PomZcZiUbDGHs0mR0A9hyecY8uqqdb7bkj8T0DaO7/k/tnH3IksSwgwcItxwkt3+pndKMGSeWapftO/jkQ9df+cbq1au1KVOmfP0A9ChXVWCfBgM+xPh4jLn3ckNVPRre45EFDyBSAP/fkXw7S9tJs7vujUfDdLZVEou0cnBvEyfOnG+gODVIbgbXxPLycqOsrOwrd9q+YoruH0ghBiageg7a8dVq8TOapWSYR8TbY7xB9aOHXbDYAm+qMrKP7awkTk8Gps2wu2oZMflME8WlYSWqY7GmOUKIRFlZWYpJj57na76WYtXUfbCCapI1M3CPaVD6P6davpONHyRp/Nsj1UUTj4TpDLekAOrJrssHiuIkrecAEkmMQMCjgt6AEpvh8xVUH3WH7at4vvU13Tf7pKwcBnl/B6UQM2R3s9+fPlK12Pew7vdN0U3sQnFQsWMH4bYW3B430faQEczI1AaOKa2E6EwhMnd81y3E7zTHFyBjNYV4ssrBVYoVtoPCfvM3rN7ewG7mtRVt++zhey1+pD37ruc0IuEOK9YRkT175aloro3QViZEZuW/c8XyayC7P92mGX9cSvuaqCmlGdal2WZJKyy7vuybjklpSVOaTc9KM7xaSql3ff+LZ/71q71rLtkppdX2zc+Y7ZY0Q7qUhuwaicflwdXuo9f2o0f31eWuf0e3zpOJwxVdLzPsBejSaLWkTEgztl2aBxZIa9dYaVX9Rlr2z78VoL0hujTb35FmvHu6o0GmgLXrUka6gcUrdL1t3jet6bvGMT3UTTx23aoK38hXQ58PH2O1LrvLSlSEUYIaql9YqdM5pyldoyXO/hD5CBKHQNib/U3XOu0UYCCankRU/QqrczuWdNk6pImUNkOK1NyWEob4XYTqxjgcGa/aa7DX8mPucX/nONotOneN6yM7Vt0pjWY7Fr4Ylt4ijdY3DDNeYUjZaUozdJQr29Zps13TMttXmnLPJMOsONswa249egrbYpVSJu6Usq3PN737Pzpk6vLFly+Te68OSiNWJs3o36QZsu9aH71QKWVUStnRFXOpuAvbsSSlrO/+OjIiVak5ZKxMyubg0cC6i5AfPMSPArp4scKtJytCfFkaSSnTITIGU45HaKNA9Eex/6yAQLe/2sOuGjrAVQfsB7Z0+bT///3PCv4PTuY/rbUjC08AAAAASUVORK5CYII=";
var LOGO_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMMAAABJCAYAAACAVJIUAAAACXBIWXMAAAsTAAALEwEAmpwYAAAHN2lUWHRYTUw6Y29tLmFkb2JlLnhtcAAAAAAAPD94cGFja2V0IGJlZ2luPSLvu78iIGlkPSJXNU0wTXBDZWhpSHpyZVN6TlRjemtjOWQiPz4gPHg6eG1wbWV0YSB4bWxuczp4PSJhZG9iZTpuczptZXRhLyIgeDp4bXB0az0iQWRvYmUgWE1QIENvcmUgNS42LWMxNDUgNzkuMTYzNDk5LCAyMDE4LzA4LzEzLTE2OjQwOjIyICAgICAgICAiPiA8cmRmOlJERiB4bWxuczpyZGY9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMiPiA8cmRmOkRlc2NyaXB0aW9uIHJkZjphYm91dD0iIiB4bWxuczp4bXA9Imh0dHA6Ly9ucy5hZG9iZS5jb20veGFwLzEuMC8iIHhtbG5zOnhtcE1NPSJodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vIiB4bWxuczpzdEV2dD0iaHR0cDovL25zLmFkb2JlLmNvbS94YXAvMS4wL3NUeXBlL1Jlc291cmNlRXZlbnQjIiB4bWxuczpzdFJlZj0iaHR0cDovL25zLmFkb2JlLmNvbS94YXAvMS4wL3NUeXBlL1Jlc291cmNlUmVmIyIgeG1sbnM6ZGM9Imh0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvIiB4bWxuczpwaG90b3Nob3A9Imh0dHA6Ly9ucy5hZG9iZS5jb20vcGhvdG9zaG9wLzEuMC8iIHhtcDpDcmVhdGVEYXRlPSIyMDI2LTEwLTEyVDEyOjA4OjM0KzA4OjAwIiB4bXA6TWV0YWRhdGFEYXRlPSIyMDI2LTEwLTEyVDEyOjA4OjM0KzA4OjAwIiB4bXA6TW9kaWZ5RGF0ZT0iMjAyNi0xMC0xMlQxMjowODozNCswODowMCIgeG1wTU06SW5zdGFuY2VJRD0ieG1wLmlpZDplZGYyZjRlNi04MDZkLWM4NGItODkyOS1lOThhMjRiZGRmNjgiIHhtcE1NOkRvY3VtZW50SUQ9ImFkb2JlOmRvY2lkOnBob3Rvc2hvcDo3ZTViOGZhYy1mZjA0LWM5NDItOThhNC05YzlhZTA4MmM3MTMiIHhtcE1NOk9yaWdpbmFsRG9jdW1lbnRJRD0ieG1wLmRpZDo0NDQ5YjRjNS1kYWUyLWFiNGItOGM4Ny1kMGQ4NjM4NTdmZGMiIGRjOmZvcm1hdD0iaW1hZ2UvcG5nIiBwaG90b3Nob3A6Q29sb3JNb2RlPSIzIj4gPHhtcE1NOkhpc3Rvcnk+IDxyZGY6U2VxPiA8cmRmOmxpIHN0RXZ0OmFjdGlvbj0ic2F2ZWQiIHN0RXZ0Omluc3RhbmNlSUQ9InhtcC5paWQ6NDQ0OWI0YzUtZGFlMi1hYjRiLThjODctZDBkODYzODU3ZmRjIiBzdEV2dDp3aGVuPSIyMDI2LTEwLTEyVDEyOjA4OjM0KzA4OjAwIiBzdEV2dDpzb2Z0d2FyZUFnZW50PSJBZG9iZSBQaG90b3Nob3AgQ0MgMjAxOSAoV2luZG93cykiIHN0RXZ0OmNoYW5nZWQ9Ii8iLz4gPHJkZjpsaSBzdEV2dDphY3Rpb249ImRlcml2ZWQiIHN0RXZ0OnBhcmFtZXRlcnM9ImNvbnZlcnRlZCBmcm9tIGFwcGxpY2F0aW9uL3ZuZC5hZG9iZS5waG90b3Nob3AgdG8gaW1hZ2UvcG5nIi8+IDxyZGY6bGkgc3RFdnQ6YWN0aW9uPSJzYXZlZCIgc3RFdnQ6aW5zdGFuY2VJRD0ieG1wLmlpZDplZGYyZjRlNi04MDZkLWM4NGItODkyOS1lOThhMjRiZGRmNjgiIHN0RXZ0OndoZW49IjIwMjYtMTAtMTJUMTI6MDg6MzQrMDg6MDAiIHN0RXZ0OnNvZnR3YXJlQWdlbnQ9IkFkb2JlIFBob3Rvc2hvcCBDQyAyMDE5IChXaW5kb3dzKSIgc3RFdnQ6Y2hhbmdlZD0iLyIvPiA8L3JkZjpTZXE+IDwveG1wTU06SGlzdG9yeT4gPHhtcE1NOkRlcml2ZWRGcm9tIHN0UmVmOmluc3RhbmNlSUQ9InhtcC5paWQ6NDQ0OWI0YzUtZGFlMi1hYjRiLThjODctZDBkODYzODU3ZmRjIiBzdFJlZjpkb2N1bWVudElEPSJ4bXAuZGlkOjQ0NDliNGM1LWRhZTItYWI0Yi04Yzg3LWQwZDg2Mzg1N2ZkYyIgc3RSZWY6b3JpZ2luYWxEb2N1bWVudElEPSJ4bXAuZGlkOjQ0NDliNGM1LWRhZTItYWI0Yi04Yzg3LWQwZDg2Mzg1N2ZkYyIvPiA8L3JkZjpEZXNjcmlwdGlvbj4gPC9yZGY6UkRGPiA8L3g6eG1wbWV0YT4gPD94cGFja2V0IGVuZD0iciI/Psk9Xb0AACOGSURBVHja7V13VBTX97/Ttu9SlSIComJXLIjdaIwae481xpoYI0aN3dhiFCvi165REwvGWGNDjb2DEjUGuyKi0jvLlpl5vz/YJbPDllmaJD/uOXuWw868eXPf/dz27nsPQwhBBVVQBQHgFSyooArKJ1LohS4125d2XzAz/6swWxVUIpT67HLJgaEMAIDZuLYCGBVUPixDKQIB4324ws/9YBWAqKD/KhiMQMB53xgHACzvu4Iq6D8HBq4lwA0fghfQswDAmAFCBSgqqPyBISVmX5Huc6071PinEQjk1WPLW9X08wwlCaIuzTCPX79JmhrUbdpVAKC51qGoz6yg/x/EkS276UOmVgssw5zJg5xq1/D6lSSIugAAJEHU9vNx/23DsgmeHIuBAQDmWnco5lp3KFYx7BVU0oSXMWqNgmziHg3s2eYTDMMcTZCCYfI2QXU7GsBA8EABFYCooH8tGDjCy48TCJpmzAq2RqNjDK4cFwzGT4WFqKB/r2WwFDQvDTtwiWVRKvdClkUZW3ZHXDOAgTRnHSqogv7tYMD5gDhy+mbejahHYxBC2QYgpF288WDYjvBzmZuWf13j7pm1n907v67Pb9tm+YBpCraCKqjEiCxjIAAAYPVqeZOn9y1aQlFkG5Zhde8S034L7DrlwL3z61Z7ebgufJuQGrpt95knsVE71ivkkr7GBrw8XFHvLkFOx87czuME1JASs68i3VpB/w4w8OIFrHljf5FMKg4GABxIAqp5u7V6dHWTb06uJtZwHdqxdvI6mVTcjdsOzTBPjp25TVdYhQr6L7hJAACwc/8fOo1Gd5D7v0ouDpM9Kjv1BwBwr+z0OR8IAMC+fpM0h99WhVWooH+VZUiJ2YcM1qGg1mjPoUuzRg3u1JwgcF/jdRKJqA0AAEUS/rwm6LcJqTOCuk27AIVrlkrDgplz77iELL1nKVtWKO5zrbUlpB17M3hC+2ZPu6XFZ0zo4h5zJdz2zAYbXtaYQSIBgJodPNB9aN/2IyQSkZteT6c7quQdRSKqqU5P38/Myr1IUaSrXk+n3rjz+PcxU8IeAIDe8KHhn1KNYjOH58aBHQE6MvddkoPFdzEt9MHmcy28Iwjtvx08QtYUhh2xJfdvZEc/zTYqpIS7RMBgBtWYFbfMmCKlAEBk+IaNIRP8+nZrtZsiCV+WRekpaZnbHj+Pv9pv9NJow716ANDxwIAECKoQIcE4/cPAciWtuQHnFhKikgQEp2/clDTGe7bJx4ogW3svq+2YASS/sBKstGXL0iI7QMbndSE+f1AwWGAU98UR73fcaBkAQPT9lMGeY4Z2/kEhl3Q391ydnn5w887jOf3HLI3igcFcJStmRlDNuTb8PvLnP7jpX2talFtVy/IHSghQLQHWzEw9DoUre1lzzzYjyJbeD3jvYrYdM20QZvpjTmBZc9lEK7ywpoRYc+9bbsBgpvO4Fc0DPGZS+zfPaNKxTaNwHMdcbDyefhWXODmw65RwAxi41awYj9FIYFzBnxHHjIM8sGcbuae7s5RhWMz4AQD4+2lc3vXIGC1v0LnVtSxYLzdHVqyLuf5xBY8EAPzu2bCezo6K1o+fx+//dOiCe4Zncz/IgoBxrTIREb64jr+f58DrUY9+HvHN6tec+1kL7ZhUDbRuXlfaOrCOQqvT40b+EASOxCKKTUnL0uwIP5cLpmtRzClMZEE++Ndx+Uzz+8gD/wcBA8ZjEm5D83CZQSyaPtRrwsjuf+A4Vkmg18A+evZmQNveM8/zXCRL7gNrxXpgZgQFBwDiybXNM1ycVTPtcWd0Ov0lz4CRfQRaB5sulhnhJRVyCfXgwvrlKqVsDAAAQkgf/z51auNOwXsNAkKbAQQfCCQAkKf3LQpq1qjGbxiGKVkWJUfeezq0x/BFd220U9DG0xtbJzk7Kn60lo188uLtwNY9p58HANS7S5Dki8Gd/HAMEzHsP8qFIHBE4DhKSc/OHjMlLPajVg3E4ZtnnCQJ3A+hf+QHw/L5QjPsfY+GI7rxYkaTuLE4YChuNsmE2d5VKok2hkyop1TIXNIzcnLTMrPz0jNycl/FJebs+vWPzJxcjZGxxMhBnRbaAQQAALymn+dyAAjiPr+6rwe1fN4Xtap5u9eWSUVuAIBpdfr40d+GnYj+64WOY6otrawrAEPI3C98nJ2U0+xlQm6e9pkh/mHMuAdgxcViDc/n/g0cK0UAACWXSUT3L6xfpVLKPv9HQDCqqqfr/+6dXycP+Dh4mxmXAvHiNBIAqMM75jQzAgEAAMexSkGN/Y9dPLR0TIf+c87y2mHMjbNcKm5nKy0vEVFVAID6dnxvxznBg67gOOZm7XrnnXN7xb1NTqFIIsAAgEJEkUQLw3vwFQ03WwlFDeBLAgw4ABC9uwTJt6z65jJJEHXMXbjwu6HAsih12boDH8lkElIhl/Sy92EIFQwsBgDY/Qv/G+Xp5rwYwzAp/9p9m6Yvqt3mq3VGwRw3rItCpZRRRrPOMCzGsPkaSk/TOADA4D7t5mEYZhdPWBZlrVh/aC0AUB1aN1T4+bhTBI5bHAiCwJFIRLJiEcXuP3olI+5tso43gCauJABQ0efCfnTgAIFLXh6uIXfOhOY26zJln5WkBQkA1OYVE2u0aV4v3AgEDrBk9Wv77L50eNnIj/rNjjADLBMPgEWszUwbixAGAORHLRvUtgUEAABnR0WlvDyd1gavMwx8QWbiRGQjTixVMJho1VmTBrazBISCUcExlzo1q7o0rFutkeGl7AAC0kQ/eDGVOygKuTTAHBAAAMQiqo5Ri7yK/GmlUiEdWRq56bcJqculUhHx7v4vf4goso49907/ul/2w8eve3ToP+cux6oYeUoBAPXk2uaFLk7Kcdba8a3qtvbykZDU9n1nRfAEpCBhMWNi/0q9u7bYbyk+wzCMrFfL+6cz+xeP6DJ4/gVr4811YSyROk+bAwAgEpGUUH44OsiV1n5nWDaDJ7MYz8005xoLBgReDCCYMEgmE/sKufF57PtMB5XMz56H6Wkm9urtvwd2H74wymjyD26f3USlkH5m6R4RRfoafWS5TNKvNICAEFKnpGW+njVp4H57gWAQQKWnuwt/zUaBS/PXxfXBLs6qiQKaIur6V92+bfWkGkYQcT/+flWkk8f22k2RhJ+N/kiaNKi+++SehW0M91oqnxfCHRYAQCYVKwS5mmptllwmcbRqGRg2g5eWF3HS89zq5iIVcpZYzCCiSGchN2i0Okaj1acIuZZh2DdvE1I3jAwO3f/Xo1ijO4Gd2ruwZbNGNXdac2lIknA3Xs+wbCqOE8qSBgOGYbLG9avvKU4bej2dw7GSyKjJoyJCh3u4OX9vT19aB9YZDAArAIA4sXt+Q5ZFeK+RPzwImTeyqVhMNRfYjqR545p79m+Z0WfwlyvucbQvZh8YCoJfoR4AkknFKgGWAbavCa7j71elhoNKVlkqEXuIKFKsp+mEsG2/b1i/40QWJ97B7LEOxXWTCgBBEISTrRuSUzPXrdt+PPVVXOKvG5ZNaGmm/ojW6fQPs3M1US9fJ5zqP2bpLXWe1jgQWM/OzZWrFoyZ6uKkHG9rUHAcc+YI3EuKJHyhHFJ2Tl4W712Iy0eWfVrN2221XRktPf33tj1nfm7WqIZ0/5aZix1V8hEAwN45Ezr7k0Hf7/vr4vqLEomog1CL1aFVwz1LZo3oNi9kdxwnbiCEgiFXrc3Kd1dFgixDJRcHb0cHeSOr+XWaSVu/9Ktqfbq2OG9O88+eNLDZ+h0nBtlIYpS6ZcBIAney5VIMGr98DQDA8bORucfPRo4bO6yzql2L+u5iMUU8e/kuNXTrsYTUtCyan2Yc1KutasG0IWMruThMwHHMSeCAKmrX8CIfP4+ntTp9rEwqLo9YgIys3HSOgGFHds4NrOvvvdUeDazO016YOHvTV00b1lD+/vP3R0QiKsCoE3yrui2/cjTE8dNhC0ed3LNgm0wq/kRImwSBe4we8sneh49f99p/9EomL4gWLmAkLihmqObttsamT4/jsh6fNJ9pyQUSi6lPDIBlwXRyskzAYMI/W79/2rGp01+PYpOM/9i+92zG9r1n06Dw/kgm+faQuSPnqZSy0fZ2qHkTf9nj5/FZuWrNaycHRbkEw/uktGTje65aMNqrdWDdXzAMkwi9Pz0z5+e2vWd+v23VpMCgJrU2m0tXe7g5z9638TvoPnzRuOO/zA/lrhGxRiKKrLtq/uitxyJuD8/TaBEA4MFje7oQOK6ydW9Afb9FL29v/1upkHYrKV4p5JKeAmTQ0sRvmYLBlqYWT/uq79EBPVqHHj8beWXlpsNJGo3OXH0MfwofGzph5aK+3VpuHdizzVSVUjZI6DPr1KyqAoCspJTMZ14eruUSDNcjH70zgn9In/brcBwT2lH6zbuUBY07Be+KPL1mQDVvt9XWYigjIBp3Cg6+dWp1kouT8kshD5FIRB2P7prbPiMrN6tDq4b7cRxTCgWSiCLrfgCWFnklZHHXM3C1OCPA9Pr4+bivnTyuV/SbuztjY6N2bPCt6ibmvQC3LogAAOJW9BO6bYt6TVVK2UC7Xg7Ln7r548q9R+URCCyLMn7a949lFInIhgLvS4v88+ngxp2Cd8Vc2TjFz8c9TMj8iIeb8+wLh5Z+Uav1l4tj3yR+hxCihYAuNi7xnZ+3u79QIHwoQgjpoRhLgktqcQ+i89Ne9lgKUiGX9L12bHn4j7M/9+GkxkhOWpBsUMdXGnNl41R/vyr/s/clc3I1OgCAFRsOJfE3HCgPpNfTkcCpCXqbkGoze6TT04927j/XbeqC7VEvb29fU9nV8Tt7nlnV03XRxUNLP27WZUr4rbtPPmNZlGbVjUtMW/nljA3PjfMG5RsMoCnO/cVxk0xm/bRa3buiNCKRiFqPH97l6pA+7Q6/eZd87q9Hr5/maXRM7RpentV93Vu6OKmGEgTuWZT+Xbn1MNNosXQ6/SPj4qES0EAahECNEMplWDYbsSgHIZTLIqSmaUbNsGwmTTNqhmHVeprJpWkmR52nzWYYJket0eXq9XRWWkZOVvjhy28hv84GAIAN+Dh4z5PrW6q6OCm/sxAon5s4e9NElUKG/3FgyS8Siago5wTgtWp4zRjW76PInp8vvvXDzOFdxgztvF1EkYUyORqN7nq7PrM25lsjVgv/cSqJmAEBAEpKyfzLw825SA1gGCZWKWVD6tXyGVKvlk/JaF2aeXb55sMcYwySmJwR7uXp6ssilIMQYgz+rF2W5unLtxO/nL7h5F+PYvVCPSEoXCpg/J9JoZnBSjO1Wn8Z8vzWNoWjSv4Vt6HUtKyN7fvNDvl6ZLfKY4d32V2UST6OP19/1cIxvwfU9xs5ffGOuGMRt/oc2DprqUopG2K8hmHYpHU/Hf86PTOHBgAsV61Rl3/LgHKLFdcWsWq1oPrU6Nb4eFWSRkWsjeHm9z8kJSZn/Fiv/dehnFjGWOJArF44xmfkoI9v2NOeOk97yrvpqIKyiE5tA6SeHs5UDR8PuVhMkR5uzgocx3AAgAvXHsTvCD+XDoXLA/hlA9zfC0onFHIJFX1u3SJnR8XXCKG8py/fTW3dc/rv21ZN8u/VJSicIHD3EopZ0m7eeTSm9xdLIgEAbp1cPaC6r/sSAKAi/3zWr/vwhXeMvNuzYVrDrh2ani3PYGAYNt6twfAmAKCF/LUvBYvAyvSwktfxyUz8+5RV3lUqLS0HTHm7eE34Vvin9p2rqYkenQKH29ukVqdPSnq4928MAxmGYSJrF7drUT9iR/i50VC4dp9b9s4tseaChMnJ1YB/q/ELIsIXn3/yIv795HlbXx/6aU7jtkH1dgudZxHkL+GYc6vAOr9Fnl4zrfmnUw+26D7tYPDYnudrVfcSTZy96TWnjyg5NSv7X+DpFGt1YVECaIuHjLTqOf2XzGz1ng/KDYQ0d+4/H/frsavZYLpghQUA1LJZbbGTo3KInYH47wSOK3Acc7QFBDOWk1tvxK2fMX7z12IUzLl0HTL/+uR5W1+f/fWHj9q1qHewJIHATWT4+biHPbm2eY5EIsLWbT+eNnH2pjc8C4ZexydlfWhJT03LWjfjh51163800Tv+fcqCQhqLZbOhGBtFFNUymF2SqNHoUPWgsTOjIkLv+nhVnmPneoWSiBOeX7n18JvPxi+/A4UXpwAAQNgP43vZK1RymbgnhmF2p+tio3ZskEpEgRiGqTAMpJz0J82yKFevp29u2HXyq6VhB1J57lIBj2+cWNm7ZjXPdfaWlhsUA52QlL6ssqvjSILAva26wc6qiU+vb6k++tuwb/64ei8bTNdXoKh7z7LsfHaeYfJQCN/orGz1EaVC2gvDMLEFly49Nj7p5ovY99qEpHQmLT37ZUnPHeHFBUKTBtXFL25vXxgfvevQi9vbl0efCxv5LiE1dsWGg588f/V+sjpPG8GyKLMUMUBrNLprz16+C27RfdrHn41ffg/M17ZjAIB7ebp+URTtCXaUnNM0k335yLKuCrmkD0HgVXAcU/KEmcRxzEEsprqOH951CRTeaZwAADwqInSIv1+V9UUBAsui9NvRTwZv/iXigNCJPJlU3PWX9VOPLpk1wotvta5HxugMeXyhiullVrY63LAGwSppNLpbfkFjv9XTzAsrLp1SIhbJL998qAEAqOLuYq7wUFeW2ST+Uk9ix9rJ/RyUsmBDmrSNg1IG3lUqQevmdYFh2DdanT4mNT1rZ55Gl5CVrU6UyySOEjHlQhC4DACAokglV3uwDJvHsKwtprPqPG1yUkrmi00/n3pw/Gxkrhm/sdAi9sM75jQRUWRAaVsopULapa6/dx8h14rFVGvDOHAtAxl9LmyMd5VKy4oYM705fOrGsAkzN744s39xOwzDZPZkmsYN63La36/KyEHjQ6I5MReGEGRhGLgIaScy+uncPqOWRMVH76omkYhaWlUeDJtsUDoyK4C53r7vrNMAAEd2zm3q7KQcU8gasSivrFOrJpZBpZAFWbqQIPCqMqm4qkwq7gIAoNXqbz54FBuKEHoDAOBbtXJzuUzS0l4L9fZ96rbArlMObFkxscaEkd0aThjZjevSyEiS1Exb+NOlW3cfazngJQLq+Y2GMiD+SjKrphnDKB4Y8DtnQkcWFQg6Pf33hp0nh/+49tckAIAug+dfeXJt8waB6yKM41a5Q+sGR64fXzm5dc/pvxtBeuXWw89dnJQu1X09hsuk4s7W2jh8+sYTAy8EWLH8OQwCx+VWAJN5/fjKXh6VndqrlLIB5mQX5adGbW20UCoxAw4AhFhECa4/EYuploEBNVsWV9gcHeT1mjWqIerXvdVJDMPMVuDt3fhdWPWgsYuM4ztpTE9XpULau5xmQQpKo2+eWNXft6pbSJGAoNNHT1+8c+jew5eyuRmsWm2+Wvrk2mbMxVn1tR2AltSqXmVLzJWN1Zt0/nadRqNDA8YuuwcA8Ozm1rZ2VAHbVHQMy+bkPxPkVgCTW6t6lU1WQWXYxb2oATReBBCYWAbqwxRjwcaQr3tZAoJB4zpwszfjh3cZKjAT9KEIu3Dwx49r+nmGFiWW02h0Nz6fFDqIAwSuWwuNOgUvzcjK3W1vu5VdHWfEXN64tnYNrwLFqdfTgtOsmIB6JpZh8yQSEWbNTdLq9Em2SkdYFqmLk14tjpuErfh+lBeOYw5lLTUOSnkfw+IVK34oQxuDXolERLi6OIwojwhgEdIAAKz78UvfBnV8NxfVWickpx/z9HCmPh/U0eL6gWcv3x0PDKg5zF6wqZSyAWd//UHV/NOpYxOS0pmS5gHDstpBvdpYBY1Wp0+nGeatCLe8olKnpxOhGPvwknaCwAQMgQE163wIAbKjzBkHADi6c15riiR8yiMYjCUEA7q3WodhmLyo7fhWdVu+ZuHY5aXVT5lU3PnykZC5tVp/uVjI9X/+9TKPk4mzFefkVPWsJLHuAtLpNM28E1FkA4uA0eregvl9qErNTSoAhIuzyr+8+hx6PV2QF69dw2tEee0nYpF63LAujiIR1RTKOcmlYsEusbF+CxeQyaJpJk+lsB6E5Ko1GVqd3moxaPRfL85DMbaLKVYJt1wmqVGOx44GAJgyvrerXCbuWl47ybBs3ra9ZzJ0On10eQdD3LvkcGO3S9Y6gs7VxcGqVczMUmdqNLr3ln5X52n/GBkc+qw4blKxwCARUdU/lKCzLEphGDaeYdh4Pc281OnpGJ2ejtHp9H9qNLoLf1y9fwwAYNSQT/oXZdLqH9Orv52cmhmq1epvC70nJ1dz8vmr95M1Gt1lAZfrAQAePolbVZ6BoKeZ10MmrDxpcGsEV4da2tfKtG1aLxaRVic1E5PT09Mzc2MtJA9uhm45OgWKWZtUVCFBAMBSFCkIDBlZub88f/X+FMuytMH/o3PUeepWzeqMs3f1mjFz8uL1+5+lErGSWyZBkoTs4ePXkSO+WR1jCJyxSi4Ow4vDoPsxr1Z2G7bw5ul9i1oHBtQ8IOSex8/jd3cdMv/qvfPrnLw8XNvbyIBoAQA6f/b95ee3tu1xVMmHl0cwxL9LWfv6TRIt9Pr9W2Y0CgzwHypgU2nQ62lbk2XoyOlb72b9+PPLHWsn93JyULjo9LSOphnt3QfPX3+/fM87sL7BdKlsFWNSly+0XNtBKevXtGH1gUK0hCCLJBG1q1fLp53Z38RUGADEAAAc/mlOC1sbZwmlPI1W8OxmZnau4NQjd9HMmClhC/ZvmdnceHKROk97UiyimpZUyXYxrMLTQeNDDhrcI5wVMNPbqW3AKcEamSRFz1+9T4UOpnVkHOV3PeLiXXVE+OK21bzdOlIkoQJDprB2DS8Y1u8jIElCqdHq7/u3Gr8UynATsYJqxlvRT9rUql5lgFwm6WhYKUVYMJVltjUFQqjAn63r7z24+JkrnDAIpuCVXlqt3p5VYXoDT5nLNx9mHzl14/MBPdqcwnHM+fT5Oyt6dgn63wcAA6vT009FFFkbANj7f7+a/iou0bgVP2i0uhIt55ZKRI4LV+1LaFDHt6ers9JkX1atjs5bs/lolHtlJ6JJg+pbrKXyxSKqPgCEgOl8WKlsFcPfQZrpMXzRQwB4DAAhg3q1VY0b3rmVl4droFIubSoWU41phk0EAB1FErXLOkkDAIgk8MrFHyhKke+zZgheA/w+MS1/n9H8uitbAbQaOGc8fD1r07NKLg59WzWrs3TXgfNvenzSXJB/npGVu/vQiesbrF0T1KRWnfq1fXbatlYodfqiHX1+mDl8fmp69rWuQ+ZfB86uei9iE575+1VhDTEnW9zYU6mQ1gAA6D9m6Z+Wrvl53ZTaAue0irwhQHEsg8n/Dvx+NePA71fPAsB5LnPe/vnzQSCJMkMBw7BG4UGHT9+c0b9bqzCxmAoyY3ovEiRRxcxhimYpOydPsLZPSErPAwAgCEImQPAQBwwMAMDAcSEPAKAPAIiQYVLOpgXDMOnMJbveWLvm8pGQBgIzXLl7D1/K3nv40lQwPTKMAAAY8c3qmPYt69ec8EW3Wu1bNlhTXGWnUsh6Duv30Ure7LkJNW/s30NozF5WbhLX5LBWOoJz/M1EsZgqMzDoaabAnw2eu+XVrCW7+lw8tLSft1flGdyJtzv3n4cF1PcbZQsMJEmSAAAv4xIErwFOSsnUGsx/ddvgZYxrB/gHnWAAwLAICSpLVillA2KjdhDJqZlX1XmazFy1NpMkCZFYREpFFCV3dlLWcXZUfC5okPP3NEVgujiqoGJ526pJ/l06NPlOJhV3L4kxIwi88soFow9Nn9jvN72eyTTlPyFTKqS1HFXyYTYVS77iKPIZ4UW1DFxAWPXP1u84vnBov48icbxwXZCrk6qjRCJqV4R0Z1RyWubJwvECsD/tO3ecwxCkztPSQd2mHQgMqHls84pvBnu6O0+iSMLnt+PXHtev42NznYWIImUAAJdvPhQMhv49WtUMXTxuN45jjvbGYRww4PlKGgn2zxVySV+hu+VZI5phU3lAAADAFkwbUmnkoI/nq5SywVDCZ4iLKLKel4drvWLGizkcpVymqVVu2goBAPbk+pZgFyflPGO7CKFchEwtCEJIbQgawQ5h4WlrwtPZUdmSZZGGZVkTzfnt+F6+347vxeb77umX2vWZGQEAbNS9Z+qmnSfvrF3Da2/I3C+a7j18KXv+1MGCFx0Z0orIFqMRQjqdnmaEvhtCkMdTLsZnsADAarW6eIVcAmVJNM0k8sCJXT++sl3Nap47y8uGD2YtA8OqzSjsUgeDOVBgSoW0M7dNDMPkhcvZi78rG0HgVWRScRWbKVgxVQUATnN8Xnj8PJ7pM2rJLQCgdHrarhV4LItybO0qhxBor96KedOpbYBALcxowHTGFHGAwWTn5r10cVaVqVDlaXSxfJfN0825awkAwaYyKaZFSwLhJ64WjruK+XyTkm5kmEAqR8S1XMaTIgs+Wp3e5rpeDDNRGDbz6wihrA07T6QhJMy9YRg2C8yfUMoCAHs96tGVsmba24TUGzwXCV7Evj9cZI3Noqy4t8lzEpLSV5QuiLV/g7CTXksFDCagYFG523WNNeOTFxwTq9PT6QJcMjnXBRIQxOkMgfwLQQF/vnVClgAxed7WuDyNNqIMExDP+o3+8RY/qO80aF60Tqe/a297Wdnqg8vWHWj7075zxyu5OAwrzb5HP3hxAkyPRbbLZSrJIAgZFleUG6JpNsectjWCQa+n7dp/lWFZm5bEGMRpNLrngoQlR50IlnfeYwGAibgYPbeUN1UowPKjp3GzcnI1/KNlWQBg37xL2Sy0IZ2ejrkeGdPXL2hscOjWY8md2jWqVsRtQgVRrlpzbNjEVU+gDEu4rfmCyBgYlxfCcQxZc0HeJ6a/sRmf4Pg/h54j224gy7BphsF5LMBFerd609E/wfzOewWHgI+b9r8XN6Ie9WZZlFiaQHibkDqz44C5F+CfzddMPj1GLP5dTzPPbLhEmXFvk+cEfTq1U+8vllyF/N3ttH1H/XjzVVziJCjhileDNXuyYefJ78D0fOgyjxlMhAshyCpPYMAwjIHCKcuCGGLxmvAXLIteWdc42lfGGINhWZtn0RnSkuhVXGKkDc159+adx/0iLt7NBdM9nvigZQCA7jNqyb1Vmw63ycxW/2LPli0Chenxg5hXAxp1nLQdTA9F54KBSU7N1L1PTFtvCQcZWbm7l68/GNTkk8lb3rxLUUP+1i0Fn8CuU8Kj7j3rrtPTUSUYJ0Rs2HGi14oNh5Kg8P619slLEfda5YLJ+CFvnljVxser0jzAMAKxCPtgIMi3CJCSlrWhYYdvjkLhyaOC3e66dwqUNqpXTZGr1hDck+vFIorNzsnTb/r5lNHVwqLPhfV1r+Q41nAetdnnvk9M39W08+TDlV0d8eO/fN8RAMQGjYmp87SZyWmZyWcv/Rm3I/xcFieoZ3mA4PKXuzMfCQDEklkj3Lt93KyLo0oeSJKEO4HjdhVAIoRoFqEsjVb/Ji4+KaLPqCXXDK4RHwiFzqX2cHMWRZ8Lu8adddZodDeuRcV8P/jLFfd578Q/nL3gzI1tqydVC6jn10KlkNamKNKdJAkVjmFSLH+3EFvualqeRvfo6Yu3p3t+vvhPTr9pM8oPAACE7LVaXDBgZgaMf0xqWYKCv8t1oe0leVkwHAoffcS3esgC+PnbQiILaT2M921u4+GC/qXE7EMAAIYT77mAwM3wlt9vTCCPLPXDnCXlb5VJXjy0tHn92j4naYaNefk6YVnrntPP85ITrBkNzd+BkeDJD2aGZ5Y8Eb7ltNR3KGswYDyG8V+wrMFgLgg1d1Ycf6cPMAMGEHCPpWdbGlhLW9Sby35gZsCLWxAirJh8QlaCT3OCjJtRQqwVgeTzzl4g8MeE329rfISy2IWbjyTj2busHS9YkkCwNNjIwu+Yhf6CAMHEbAyUNTCAlX7Z4i9rBphgpzBZ6geykpJkzfAOrFhGc+/C57c1hYnZOb5QlHRqSYKB3wFzWqqsLYMlzY4EAtqiFS2CwNnTT3uut2QNMDuVF7KjP4gjxMiGtRHCb2sWDSvhvpcZGIRotA9JqJiCa04IUTGfWxJAx0roGciOdzdnFewRyJJ+hxLlMVmGgvdfIPT/uC+oGIrhXyEvJFRQBVUoPvuySRVUQf91witYUEEVlE//B5wELoMOTZgDAAAAAElFTkSuQmCC";

// src/client/log.ts
var PREFIX = "[petit-planet]";
var DEBUG_GLOBAL = "__PETIT_PLANET_LOG__";
var DEBUG_STORAGE_KEY = "petit-planet:log";
var ON = /^(?:1|on|true|yes|verbose|debug)$/i;
var OFF = /^(?:0|off|false|no|none|silent)$/i;
function isRecord(value) {
  return typeof value === "object" && value !== null;
}
function formatValue(value) {
  if (value === null || value === void 0) return "null";
  if (typeof value === "string") {
    const clean = value.replace(/[\r\n]+/g, " ").trim();
    return /[\s"]/.test(clean) ? JSON.stringify(clean) : clean;
  }
  return String(value);
}
function formatClientLogLine(event, fields = {}) {
  const parts = Object.entries(fields).filter(([, value]) => value !== void 0).map(([key, value]) => `${key}=${formatValue(value)}`);
  return `${PREFIX} event=${event}${parts.length > 0 ? ` ${parts.join(" ")}` : ""}`;
}
function storedFlag(scope) {
  let stored;
  try {
    const storage = scope.localStorage;
    if (!isRecord(storage) || typeof storage.getItem !== "function") return null;
    stored = storage.getItem.call(storage, DEBUG_STORAGE_KEY);
  } catch {
    return null;
  }
  if (typeof stored !== "string") return null;
  if (ON.test(stored.trim())) return true;
  if (OFF.test(stored.trim())) return false;
  return null;
}
function builtForDevelopment() {
  try {
    return false;
  } catch {
    return false;
  }
}
function clientLogEnabled(scope = globalThis) {
  if (!isRecord(scope)) return false;
  const explicit = scope[DEBUG_GLOBAL];
  if (explicit === true) return true;
  if (explicit === false) return false;
  const stored = storedFlag(scope);
  if (stored !== null) return stored;
  return builtForDevelopment();
}
function emitClientLog(level, line) {
  if (!clientLogEnabled()) return;
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}
function writeClientLog(level, event, fields = {}) {
  emitClientLog(level, formatClientLogLine(event, fields));
}

// src/client/assistant-icon.ts
var ASSISTANT_ICON_STYLE_MARKER = "data-petit-planet-assistant-icon";
var DEFAULT_ASSISTANT_ICON_POLL_MS = 1e3;
var LOG_PREFIX = "[petit-planet]";
function getDocument() {
  const candidate = globalThis.document;
  if (typeof candidate !== "object" || candidate === null) return null;
  const doc = candidate;
  return typeof doc.createElement === "function" ? candidate : null;
}
var defaultStyleHost = {
  createElement() {
    const doc = getDocument();
    if (doc === null) throw new Error("document \u4E0D\u53EF\u7528");
    return doc.createElement("style");
  },
  append(element) {
    const doc = getDocument();
    const parent = doc?.head ?? doc?.documentElement ?? null;
    if (parent === null || typeof parent.appendChild !== "function") {
      throw new Error("\u6837\u5F0F\u5BBF\u4E3B\u4E0D\u53EF\u7528");
    }
    parent.appendChild(element);
  },
  remove(element) {
    const node = element;
    if (typeof node.remove === "function") {
      node.remove();
      return;
    }
    if (node.parentNode && typeof node.parentNode.removeChild === "function") {
      node.parentNode.removeChild(element);
    }
  }
};
var defaultTimers = {
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle)
};
function isRecord2(value) {
  return typeof value === "object" && value !== null;
}
function errorMessage(error) {
  if (error instanceof Error && error.message.trim() !== "") return error.message;
  if (typeof error === "string" && error.trim() !== "") return error;
  return "\u672A\u77E5\u9519\u8BEF";
}
function formatLogValue(value) {
  if (value === null || value === void 0) return "null";
  if (typeof value === "string") {
    const clean = value.replace(/[\r\n]+/g, " ").trim();
    return /[\s"]/.test(clean) ? JSON.stringify(clean) : clean;
  }
  return String(value);
}
function escapeCssFallback(value) {
  let result = "";
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    const char = value.charAt(index);
    if (code === 0) {
      result += "\uFFFD";
      continue;
    }
    if (code >= 1 && code <= 31 || code === 127) {
      result += `\\${code.toString(16)} `;
      continue;
    }
    if (index === 0 && code >= 48 && code <= 57) {
      result += `\\${code.toString(16)} `;
      continue;
    }
    if (index === 1 && code >= 48 && code <= 57 && value.charCodeAt(0) === 45) {
      result += `\\${code.toString(16)} `;
      continue;
    }
    if (index === 0 && code === 45 && value.length === 1) {
      result += "\\-";
      continue;
    }
    if (code >= 128 || code === 45 || code === 95 || code >= 48 && code <= 57 || code >= 65 && code <= 90 || code >= 97 && code <= 122) {
      result += char;
      continue;
    }
    result += `\\${char}`;
  }
  return result;
}
function escapeCssValue(value) {
  const css = globalThis.CSS;
  if (isRecord2(css) && typeof css.escape === "function") {
    try {
      const escaped = css.escape.call(css, value);
      if (typeof escaped === "string") return escaped;
    } catch {
    }
  }
  return escapeCssFallback(String(value));
}
function buildAssistantIconCss(workspaceId, iconUrl) {
  const escapedId = escapeCssValue(workspaceId);
  const row2 = `[data-row-key="workspace:${escapedId}"]`;
  const iconSlot = `${row2} > span:first-child`;
  return [
    `${iconSlot} > svg { display: none; }`,
    `${iconSlot} { background: url("${iconUrl}") center / 14px 14px no-repeat; }`
  ].join("\n");
}
function isAssistantStatus(value) {
  return value === "pending" || value === "ready" || value === "failed";
}
function safeGet(target, name2) {
  if (!isRecord2(target)) return void 0;
  try {
    const get = target.get;
    if (typeof get !== "function") return void 0;
    return get.call(target, name2);
  } catch {
    return void 0;
  }
}
function installAssistantIcon(ctx, options = {}) {
  const transport = options.transport ?? api;
  const timers = options.timers ?? defaultTimers;
  const pollMs = options.pollMs ?? DEFAULT_ASSISTANT_ICON_POLL_MS;
  const iconUrl = options.iconUrl ?? ICON_DATA_URL;
  const getStyleHost = options.getStyleHost ?? (() => defaultStyleHost);
  let disposed = false;
  let currentState = null;
  let stateLoading = false;
  let pollTimer = null;
  let pollTimerActive = false;
  let pollAttempt = 0;
  let injected = null;
  let lastWorkspaceId = null;
  let subscribedList = null;
  let subscriptionUnsubscribe = null;
  let injectedScope = null;
  let injectFiber = null;
  let requestedMode = null;
  let degraded = false;
  let modeEpoch = 0;
  let modeQueue = Promise.resolve();
  function writeLog2(level, event, fields) {
    const parts = Object.entries(fields).filter(([, value]) => value !== void 0).map(([key, value]) => `${key}=${formatLogValue(value)}`);
    const line = `${LOG_PREFIX} event=${event}${parts.length > 0 ? ` ${parts.join(" ")}` : ""}`;
    if (options.log) options.log(level, line);
    else emitClientLog(level, line);
  }
  function resolveService() {
    if (typeof options.getService === "function") {
      try {
        const value = options.getService();
        return isRecord2(value) ? value : null;
      } catch {
        return null;
      }
    }
    if (Object.prototype.hasOwnProperty.call(options, "service")) {
      return isRecord2(options.service) ? options.service : null;
    }
    let candidate;
    if (isRecord2(ctx) && typeof ctx.get === "function") {
      candidate = safeGet(ctx, "workspaces");
    } else {
      candidate = safeGet(injectedScope, "workspaces");
    }
    return isRecord2(candidate) ? candidate : null;
  }
  function resolveWorkspace(path) {
    const service = resolveService();
    let rawList;
    try {
      rawList = service === null ? void 0 : service.list;
    } catch {
      rawList = void 0;
    }
    let list = null;
    if (isRecord2(rawList)) {
      try {
        const getSnapshot = rawList.getSnapshot;
        if (typeof getSnapshot === "function") list = rawList;
      } catch {
        list = null;
      }
    }
    const serviceAvailable = list !== null;
    let snapshotAvailable = false;
    let items = [];
    if (list !== null) {
      try {
        const getSnapshot = list.getSnapshot;
        if (typeof getSnapshot === "function") {
          const snapshot = getSnapshot.call(list);
          if (isRecord2(snapshot) && Array.isArray(snapshot.items)) {
            snapshotAvailable = true;
            items = snapshot.items;
          }
        }
      } catch {
        snapshotAvailable = false;
      }
    }
    let matchedId = null;
    let reason;
    if (!serviceAvailable) {
      reason = "service-missing";
    } else if (!snapshotAvailable) {
      reason = "workspace-missing";
    } else if (typeof path !== "string" || path === "") {
      reason = "path-missing";
    } else {
      for (const item of items) {
        if (!isRecord2(item) || item.path !== path) continue;
        const id = item.workspaceId;
        if (typeof id === "string" && id !== "") {
          matchedId = id;
          break;
        }
      }
      reason = matchedId !== null ? "matched" : "workspace-missing";
    }
    return { list, serviceAvailable, snapshotAvailable, matchedId, reason };
  }
  function unsubscribeCurrent() {
    const unsubscribe = subscriptionUnsubscribe;
    subscriptionUnsubscribe = null;
    subscribedList = null;
    if (unsubscribe === null) return;
    try {
      unsubscribe();
    } catch (error) {
      writeLog2("warn", "assistant.icon.subscribe", { outcome: "failed", message: errorMessage(error) });
    }
  }
  function syncSubscription(list) {
    if (list === null || !isRecord2(list)) {
      if (subscribedList !== null) unsubscribeCurrent();
      return;
    }
    let subscribe;
    try {
      subscribe = list.subscribe;
    } catch {
      subscribe = void 0;
    }
    if (typeof subscribe !== "function") {
      if (subscribedList !== null) unsubscribeCurrent();
      return;
    }
    if (subscribedList === list) return;
    unsubscribeCurrent();
    try {
      const unsubscribe = subscribe.call(list, () => {
        onSnapshotChange();
      });
      subscribedList = list;
      subscriptionUnsubscribe = typeof unsubscribe === "function" ? unsubscribe : null;
    } catch (error) {
      writeLog2("warn", "assistant.icon.subscribe", { outcome: "failed", message: errorMessage(error) });
    }
  }
  function clearPollTimer() {
    if (!pollTimerActive) return;
    timers.clearTimeout(pollTimer);
    pollTimer = null;
    pollTimerActive = false;
  }
  function stopPolling() {
    clearPollTimer();
    pollAttempt = 0;
  }
  function schedulePoll() {
    if (disposed || pollTimerActive) return;
    pollAttempt += 1;
    writeLog2("info", "assistant.icon.poll", {
      status: "pending",
      attempt: pollAttempt,
      intervalMs: pollMs
    });
    pollTimerActive = true;
    pollTimer = timers.setTimeout(() => {
      pollTimer = null;
      pollTimerActive = false;
      if (disposed) return;
      void loadState();
    }, pollMs);
  }
  function resolveStyleHost() {
    let host;
    try {
      host = getStyleHost();
    } catch (error) {
      throw new Error(errorMessage(error));
    }
    if (!isRecord2(host) || typeof host.createElement !== "function" || typeof host.append !== "function" || typeof host.remove !== "function") {
      throw new Error("\u6837\u5F0F\u5BBF\u4E3B\u4E0D\u53EF\u7528");
    }
    return host;
  }
  function removeStyle(reason) {
    const current = injected;
    if (current === null) return false;
    injected = null;
    try {
      current.host.remove(current.element);
      writeLog2("info", "assistant.icon.style", {
        workspaceId: current.workspaceId,
        action: "remove",
        reason
      });
      return true;
    } catch (error) {
      writeLog2("error", "assistant.icon.style", {
        workspaceId: current.workspaceId,
        action: "failed",
        reason,
        message: errorMessage(error)
      });
      return false;
    }
  }
  function requestMode(mode, reason, workspaceId, force = false) {
    if (disposed) return;
    if (!force && requestedMode === mode) return;
    modeEpoch += 1;
    const epoch = modeEpoch;
    requestedMode = mode;
    if (mode === "emoji") degraded = true;
    const run = async () => {
      if (disposed) return;
      writeLog2("info", "assistant.icon.mode", {
        mode,
        reason,
        workspaceId,
        outcome: "requested"
      });
      let result;
      try {
        result = await transport.assistantSetIconMode(mode);
      } catch (error) {
        result = { ok: false, error: { kind: "network", message: errorMessage(error) } };
      }
      if (disposed) return;
      if (isRecord2(result) && result.ok === true) {
        if (epoch === modeEpoch && mode === "css") degraded = false;
        writeLog2("info", "assistant.icon.mode", {
          mode,
          reason,
          workspaceId,
          outcome: "ok"
        });
        return;
      }
      let message = "\u56FE\u6807\u6A21\u5F0F\u5207\u6362\u5931\u8D25";
      if (isRecord2(result) && isRecord2(result.error) && typeof result.error.message === "string" && result.error.message.trim() !== "") {
        message = result.error.message;
      }
      writeLog2("warn", "assistant.icon.mode", {
        mode,
        reason,
        workspaceId,
        outcome: "failed",
        message
      });
      if (epoch === modeEpoch) requestedMode = null;
    };
    modeQueue = modeQueue.then(run, run);
  }
  function applyMatchedWorkspace(workspaceId) {
    const replacing = injected !== null && injected.workspaceId !== workspaceId;
    if (replacing) removeStyle("id-changed");
    if (injected === null || injected.workspaceId !== workspaceId) {
      try {
        const host = resolveStyleHost();
        const element = host.createElement();
        if (!isRecord2(element) || typeof element.setAttribute !== "function") {
          throw new Error("\u6837\u5F0F\u5143\u7D20\u4E0D\u53EF\u7528");
        }
        element.setAttribute(ASSISTANT_ICON_STYLE_MARKER, "");
        element.textContent = buildAssistantIconCss(workspaceId, iconUrl);
        host.append(element);
        injected = { workspaceId, element, host };
        writeLog2("info", "assistant.icon.style", {
          workspaceId,
          action: "inject",
          reason: replacing ? "id-changed" : "ready"
        });
      } catch (error) {
        writeLog2("error", "assistant.icon.style", {
          workspaceId,
          action: "failed",
          reason: replacing ? "id-changed" : "ready",
          message: errorMessage(error)
        });
        requestMode("emoji", "style-inject-failed", workspaceId);
        return;
      }
    }
    if (replacing) requestMode("css", "id-changed", workspaceId, true);
    else if (degraded) requestMode("css", "capability-restored", workspaceId);
    else requestMode("css", "ready", workspaceId);
  }
  function applyUnavailableWorkspace(reason, stateWorkspaceId) {
    if (reason === "service-missing") {
      removeStyle("capability-lost");
      requestMode("emoji", "service-missing", stateWorkspaceId);
      return;
    }
    removeStyle("workspace-removed");
    requestMode("emoji", "workspace-missing", stateWorkspaceId);
  }
  function reconcileReady() {
    if (disposed) return;
    const state2 = currentState;
    if (state2 === null || state2.status !== "ready") return;
    const stateWorkspaceId = typeof state2.workspaceId === "string" && state2.workspaceId !== "" ? state2.workspaceId : null;
    if (stateWorkspaceId === null) {
      removeStyle("capability-lost");
      return;
    }
    const path = typeof state2.path === "string" ? state2.path : "";
    const resolution = resolveWorkspace(path);
    syncSubscription(resolution.list);
    writeLog2(resolution.matchedId !== null ? "info" : "warn", "assistant.icon.resolve", {
      serviceAvailable: resolution.serviceAvailable,
      snapshotAvailable: resolution.snapshotAvailable,
      matched: resolution.matchedId !== null,
      reason: resolution.reason
    });
    if (resolution.matchedId !== null) {
      lastWorkspaceId = resolution.matchedId;
      applyMatchedWorkspace(resolution.matchedId);
    } else {
      applyUnavailableWorkspace(resolution.reason, stateWorkspaceId);
    }
  }
  function onSnapshotChange() {
    if (disposed) return;
    if (currentState === null || currentState.status !== "ready") return;
    reconcileReady();
  }
  function onServiceMayHaveChanged() {
    if (disposed) return;
    if (currentState === null || currentState.status !== "ready") return;
    reconcileReady();
  }
  async function loadState() {
    if (disposed || stateLoading) return;
    stateLoading = true;
    let envelope;
    try {
      envelope = await transport.assistantState();
    } catch (error) {
      envelope = { ok: false, error: { kind: "network", message: errorMessage(error) } };
    }
    stateLoading = false;
    if (disposed) return;
    if (!isRecord2(envelope)) {
      envelope = { ok: false, error: { kind: "server", message: "\u5DE5\u4F5C\u533A\u72B6\u6001\u6570\u636E\u683C\u5F0F\u5F02\u5E38" } };
    }
    if (envelope.ok !== true) {
      let message = "\u65E0\u6CD5\u83B7\u53D6\u5DE5\u4F5C\u533A\u72B6\u6001";
      const error = envelope.error;
      if (isRecord2(error) && typeof error.message === "string" && error.message.trim() !== "") {
        message = error.message;
      }
      currentState = null;
      stopPolling();
      removeStyle("capability-lost");
      writeLog2("warn", "assistant.icon.status", {
        status: "failed",
        hasWorkspaceId: false,
        hasPath: false,
        transportError: message
      });
      return;
    }
    const rawState = envelope.state;
    if (!isRecord2(rawState) || typeof rawState.status !== "string" || !isAssistantStatus(rawState.status)) {
      currentState = null;
      stopPolling();
      removeStyle("capability-lost");
      writeLog2("warn", "assistant.icon.status", {
        status: "failed",
        hasWorkspaceId: false,
        hasPath: false,
        transportError: "\u5DE5\u4F5C\u533A\u72B6\u6001\u6570\u636E\u683C\u5F0F\u5F02\u5E38"
      });
      return;
    }
    const state2 = rawState;
    currentState = state2;
    const hasWorkspaceId = typeof state2.workspaceId === "string" && state2.workspaceId !== "";
    const hasPath = typeof state2.path === "string" && state2.path !== "";
    writeLog2(state2.status === "failed" ? "warn" : "info", "assistant.icon.status", {
      status: state2.status,
      hasWorkspaceId,
      hasPath
    });
    if (state2.status === "pending") {
      schedulePoll();
      return;
    }
    stopPolling();
    if (state2.status === "failed" || !hasWorkspaceId) {
      removeStyle("capability-lost");
      return;
    }
    reconcileReady();
  }
  void loadState();
  let injectFn;
  try {
    injectFn = isRecord2(ctx) ? ctx.inject : void 0;
  } catch {
    injectFn = void 0;
  }
  if (isRecord2(ctx) && typeof injectFn === "function") {
    try {
      injectFiber = injectFn.call(
        ctx,
        ["workspaces"],
        (scope) => {
          if (disposed) return;
          if (isRecord2(scope) && typeof scope.get === "function") {
            injectedScope = scope;
          }
          onServiceMayHaveChanged();
        }
      );
    } catch {
      injectFiber = null;
    }
  }
  return function dispose() {
    if (disposed) return;
    disposed = true;
    stopPolling();
    const styleRemoved = removeStyle("disposed");
    unsubscribeCurrent();
    const fiber = injectFiber;
    injectFiber = null;
    if (isRecord2(fiber) && typeof fiber.dispose === "function") {
      try {
        ;
        fiber.dispose();
      } catch {
      }
    }
    writeLog2("info", "assistant.icon.dispose", {
      workspaceId: lastWorkspaceId,
      styleRemoved,
      unsubscribed: true
    });
  };
}

// src/client/panel.tsx
var import_react16 = require("react");

// src/client/theme.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var C = {
  night: "#12233C",
  nightSoft: "#1B2B4A",
  ink: "#3A2E22",
  inkSoft: "#7A6550",
  cream: "#FBF3E2",
  paper: "#FFFDF6",
  gold: "#F5C84B",
  goldDeep: "#D3BC8E",
  brown: "#B57731",
  sky: "#8FD3E8",
  blue: "#556AD0",
  coral: "#E1624A"
};
var CSS = `
.pp-root,.pp-root *,.pp-root *::before,.pp-root *::after{box-sizing:border-box;}
.pp-root{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;color:${C.cream};
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,system-ui,sans-serif;
  background:radial-gradient(130% 90% at 12% -10%, #2A4066 0%, #1B2B4A 42%, #101E33 100%);}
.pp-stars{position:absolute;inset:0;pointer-events:none;opacity:.55;
  background-image:radial-gradient(rgba(251,243,226,.9) 1px,transparent 1.3px),radial-gradient(rgba(245,200,75,.75) 1.2px,transparent 1.6px),radial-gradient(rgba(143,211,232,.6) 1px,transparent 1.4px);
  background-size:130px 130px,210px 210px,310px 310px;background-position:12px 24px,70px 90px,180px 40px;}
.pp-glow{position:absolute;width:280px;height:280px;right:-90px;top:-120px;border-radius:50%;
  background:radial-gradient(circle,rgba(245,200,75,.22),transparent 65%);pointer-events:none;}
.pp-top{position:relative;display:flex;align-items:center;gap:10px;padding:14px 14px 10px;flex:none;}
.pp-logo{height:24px;width:auto;filter:drop-shadow(0 2px 6px rgba(0,0,0,.35));}
.pp-top-title{font-size:13px;letter-spacing:.14em;color:rgba(251,243,226,.72);font-weight:600;}
.pp-top-actions{margin-left:auto;display:flex;gap:6px;}
.pp-iconbtn{width:28px;height:28px;border-radius:9px;border:1px solid rgba(211,188,142,.35);
  background:rgba(251,243,226,.06);color:${C.cream};font-size:14px;line-height:1;display:grid;place-items:center;cursor:pointer;
  transition:background .15s ease,border-color .15s ease,transform .15s ease;}
.pp-iconbtn:hover{background:rgba(245,200,75,.16);border-color:rgba(245,200,75,.6);}
.pp-iconbtn:active{transform:scale(.94);}
.pp-iconbtn:disabled{opacity:.4;cursor:default;}
.pp-scroll{position:relative;flex:1;overflow-y:auto;overflow-x:hidden;padding:4px 14px 22px;}
.pp-scroll::-webkit-scrollbar{width:6px;}
.pp-scroll::-webkit-scrollbar-thumb{background:rgba(211,188,142,.32);border-radius:99px;}

.pp-card{position:relative;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);color:${C.ink};
  border-radius:20px;border:1px solid rgba(211,188,142,.9);
  box-shadow:0 12px 30px rgba(6,12,24,.38),inset 0 1px 0 #fff;}
.pp-card + .pp-card{margin-top:14px;}
.pp-card-pad{padding:16px;}

.pp-hero{display:flex;gap:14px;align-items:center;padding:18px 16px 16px;overflow:hidden;}
.pp-hero::before{content:"";position:absolute;right:0;top:0;bottom:0;width:52%;pointer-events:none;opacity:.5;
  background:url("/petit-planet/assets/hero.jpg") right 38%/cover no-repeat;
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 62%);mask-image:linear-gradient(90deg,transparent,#000 62%);}
.pp-hero::after{z-index:1;pointer-events:none;}
.pp-hero-main,.pp-avatar{position:relative;z-index:1;}
.pp-hero::after{content:"";position:absolute;right:-40px;top:-56px;width:150px;height:150px;border-radius:50%;
  background:radial-gradient(circle,rgba(245,200,75,.35),transparent 68%);}
.pp-avatar{width:62px;height:62px;border-radius:50%;flex:none;object-fit:cover;
  border:2px solid ${C.goldDeep};box-shadow:0 0 0 3px rgba(245,200,75,.22),0 6px 14px rgba(58,46,34,.18);background:${C.nightSoft};}
.pp-avatar-fallback{display:grid;place-items:center;font-size:24px;font-weight:800;color:${C.cream};
  background:linear-gradient(160deg,${C.blue},${C.nightSoft});}
.pp-hero-main{min-width:0;flex:1;}
.pp-name{font-size:19px;font-weight:800;line-height:1.2;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.pp-sub{margin-top:5px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.pp-pill{display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:99px;font-size:11px;font-weight:600;
  color:${C.brown};background:rgba(245,200,75,.18);border:1px solid rgba(181,119,49,.35);}
.pp-pill.sky{color:#2C5C74;background:rgba(143,211,232,.2);border-color:rgba(85,106,208,.3);}
.pp-uid{margin-top:7px;font-size:11px;color:${C.inkSoft};letter-spacing:.05em;}

.pp-stats{display:flex;gap:10px;padding:14px 16px;}
.pp-stat{flex:1;min-width:0;position:relative;padding:10px 12px;border-radius:14px;background:rgba(27,43,74,.055);
  border:1px dashed rgba(181,119,49,.35);}
.pp-stat-label{font-size:10.5px;color:${C.inkSoft};letter-spacing:.08em;}
.pp-stat-value{margin-top:4px;font-size:21px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums;line-height:1;}
.pp-stat-value small{font-size:11px;font-weight:600;color:${C.inkSoft};margin-left:2px;}

.pp-section-head{display:flex;align-items:center;gap:7px;margin:0 0 11px;}
.pp-section-head::before{content:"";width:7px;height:7px;flex:none;transform:rotate(45deg);border-radius:1.5px;
  background:linear-gradient(140deg,${C.gold},${C.brown});box-shadow:0 0 0 2px rgba(245,200,75,.18);}
.pp-section-head::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,rgba(181,119,49,.32),rgba(181,119,49,0));margin-left:4px;}
.pp-section-title{font-size:13px;font-weight:800;color:${C.ink};letter-spacing:.06em;}
.pp-section-note{margin-left:auto;font-size:10.5px;color:${C.inkSoft};white-space:nowrap;}

.pp-codex-score{display:flex;align-items:flex-end;gap:10px;padding:16px 16px 6px;}
.pp-codex-num{font-size:34px;font-weight:800;line-height:.95;color:${C.ink};font-variant-numeric:tabular-nums;}
.pp-codex-num small{font-size:12px;font-weight:700;color:${C.inkSoft};margin-left:3px;}
.pp-codex-meta{font-size:11px;color:${C.inkSoft};line-height:1.5;padding-bottom:3px;}
.pp-bars{padding:6px 16px 16px;display:flex;flex-direction:column;gap:11px;}
.pp-bar-row{display:grid;grid-template-columns:1fr auto;gap:2px 8px;}
.pp-bar-name{font-size:12px;font-weight:600;color:${C.ink};}
.pp-bar-num{font-size:11px;color:${C.inkSoft};font-variant-numeric:tabular-nums;}
.pp-bar-track{grid-column:1 / -1;height:7px;border-radius:99px;background:rgba(58,46,34,.09);overflow:hidden;}
.pp-bar-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,${C.goldDeep},${C.gold});
  box-shadow:0 0 8px rgba(245,200,75,.55);transition:width .6s cubic-bezier(.22,.8,.24,1);}

.pp-chips{display:flex;flex-wrap:wrap;gap:8px;padding:2px;}
.pp-chip{display:inline-flex;align-items:center;gap:7px;padding:6px 11px 6px 6px;border-radius:99px;
  background:${C.paper};border:1px solid rgba(211,188,142,.9);color:${C.ink};font-size:12px;font-weight:600;
  box-shadow:0 3px 8px rgba(6,12,24,.22);}
.pp-chip-initial{width:22px;height:22px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:800;
  color:${C.cream};background:linear-gradient(150deg,${C.sky},${C.blue});overflow:hidden;}
.pp-chip-initial img{width:100%;height:100%;object-fit:cover;display:block;}
.pp-chip-lv{font-size:10px;font-weight:700;color:${C.brown};background:rgba(245,200,75,.18);
  border-radius:99px;padding:1px 6px;letter-spacing:.02em;}
.pp-pill.gold{color:${C.ink};background:linear-gradient(180deg,#FFE9A8,${C.gold});border-color:rgba(181,119,49,.45);font-weight:800;}
.pp-chip.more{color:${C.cream};background:rgba(251,243,226,.1);border-color:rgba(251,243,226,.25);box-shadow:none;padding:6px 11px;}

.pp-cardgrid{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
.pp-mini{padding:10px 12px;border-radius:13px;background:rgba(27,43,74,.055);border:1px dashed rgba(181,119,49,.3);}
.pp-mini-label{font-size:10.5px;color:${C.inkSoft};}
.pp-mini-value{margin-top:3px;font-size:15px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums;}

.pp-notice{display:flex;gap:8px;padding:9px 12px;border-radius:12px;font-size:11px;line-height:1.5;
  color:#8A4B1E;background:rgba(245,200,75,.16);border:1px solid rgba(181,119,49,.25);margin-top:10px;}
.pp-error{font-size:12px;line-height:1.6;color:#9C3524;background:rgba(225,98,74,.1);border:1px solid rgba(225,98,74,.32);
  border-radius:12px;padding:10px 12px;}
.pp-muted{font-size:12px;color:rgba(251,243,226,.62);line-height:1.6;}

.pp-btn{appearance:none;border:none;cursor:pointer;border-radius:99px;padding:10px 20px;font-size:13px;font-weight:800;
  color:#3A2E22;background:linear-gradient(180deg,#FFDD7A,${C.gold});box-shadow:0 6px 16px rgba(245,200,75,.32),inset 0 1px 0 #fff8;
  transition:transform .14s ease,box-shadow .14s ease,filter .14s ease;}
.pp-btn:hover{transform:translateY(-1px);box-shadow:0 9px 20px rgba(245,200,75,.4),inset 0 1px 0 #fff8;}
.pp-btn:active{transform:translateY(0) scale(.98);}
.pp-btn:disabled{filter:grayscale(.35);opacity:.6;cursor:default;transform:none;}
.pp-link{appearance:none;background:none;border:none;padding:0;cursor:pointer;font-size:11.5px;color:${C.inkSoft};
  text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(181,119,49,.45);}
.pp-link:hover{color:${C.brown};}

.pp-scroll-center{display:flex;flex-direction:column;justify-content:center;padding-bottom:30px;}
.pp-bind-wrap{display:flex;flex-direction:column;gap:14px;flex:1;min-height:0;}
.pp-bind-wrap .pp-bind{margin:auto 0;width:100%;}
.pp-bind{padding:22px 18px 20px;text-align:center;}
.pp-bind-foot{text-align:center;color:rgba(251,243,226,.5);padding-top:10px;}
.pp-bind-foot img{height:21px;width:auto;opacity:.72;display:inline-block;}
.pp-bind-foot p{margin:7px 0 0;font-size:10.5px;letter-spacing:.22em;}
.pp-bind-title{font-size:17px;font-weight:800;color:${C.ink};}
.pp-bind-sub{margin-top:6px;font-size:12px;color:${C.inkSoft};line-height:1.6;}
.pp-qr-wrap{margin:16px auto 10px;width:196px;height:196px;padding:10px;border-radius:18px;background:${C.paper};
  border:1px solid rgba(211,188,142,.95);box-shadow:0 8px 22px rgba(6,12,24,.2);}
.pp-qr{width:100%;height:100%;display:block;border-radius:10px;}
.pp-qr-veil{position:relative;}
.pp-qr-veil[data-dim="true"] .pp-qr{opacity:.25;filter:blur(2px);}
.pp-qr-veil[data-dim="true"]::after{content:attr(data-label);position:absolute;inset:0;display:grid;place-items:center;
  font-size:12px;font-weight:700;color:${C.ink};}
.pp-bind-status{margin:2px 0 14px;font-size:12px;color:${C.inkSoft};min-height:18px;}
.pp-bind-status[data-tone="ok"]{color:#3E7A46;}
.pp-bind-status[data-tone="bad"]{color:#9C3524;}
.pp-cookie{margin-top:14px;text-align:left;display:flex;flex-direction:column;gap:8px;}
.pp-textarea{width:100%;min-height:78px;resize:vertical;border-radius:12px;border:1px solid rgba(181,119,49,.35);
  background:${C.paper};color:${C.ink};font-size:11.5px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;
  padding:9px 11px;outline:none;box-sizing:border-box;}
.pp-textarea:focus{border-color:${C.gold};box-shadow:0 0 0 3px rgba(245,200,75,.22);}
.pp-row{display:flex;align-items:center;gap:10px;}

.pp-loading{position:relative;display:flex;flex-direction:column;align-items:center;gap:12px;padding:48px 0;}
.pp-spinner{width:26px;height:26px;border-radius:50%;border:2.5px solid rgba(251,243,226,.25);border-top-color:${C.gold};
  animation:pp-spin .9s linear infinite;}
@keyframes pp-spin{to{transform:rotate(360deg);}}
.pp-fade{animation:pp-fade .32s ease both;}
@keyframes pp-fade{from{opacity:0;transform:translateY(6px);}to{opacity:1;transform:none;}}
`;
function PanelStyles() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: CSS });
}
function Spinner() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "pp-loading", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "pp-spinner" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "pp-muted", children: "\u6B63\u5728\u8BFB\u53D6\u661F\u5E03\u8C37\u5730\u7684\u6863\u6848\u2026" })
  ] });
}
function SectionTitle({ title, note }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "pp-section-head", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "pp-section-title", children: title }),
    note === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "pp-section-note", children: note })
  ] });
}
function initialOf(name2) {
  return (name2 ?? "?").trim().slice(0, 1) || "?";
}

// src/client/archive-view.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
function num(value) {
  return value === void 0 ? "\u2014" : String(value);
}
function Archive({ archive, busy, onRefresh, onLogout }) {
  const { account, companions, codex, card, degraded } = archive;
  const housing = card?.stats.find((item) => item.label.includes("\u623F\u5C4B"));
  const metrics = [
    { label: "\u5165\u4F4F\u5929\u6570", value: num(account.loginDays), suffix: "\u5929" },
    { label: "\u9732\u5361\u6811", value: num(account.treeLevel), suffix: "\u7EA7" },
    { label: "\u53CB\u90BB", value: num(companions.count), suffix: "\u4F4D" }
  ];
  if (housing !== void 0) metrics.push({ label: "\u623F\u5C4B\u8BC4\u5206", value: housing.value });
  const shownLabels = new Set(metrics.map((item) => item.label));
  const extraCardStats = card === null ? [] : card.stats.filter((item) => !shownLabels.has(item.label));
  const degradedOf = (section) => degraded.find((item) => item.section === section);
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-fade", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-card pp-hero", children: [
      account.avatarUrl === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-avatar pp-avatar-fallback", children: initialOf(account.nickname) }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("img", { className: "pp-avatar", src: account.avatarUrl, alt: "", referrerPolicy: "no-referrer" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-hero-main", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-name", children: account.nickname ?? "\u661F\u5E03\u8C37\u5730\u65C5\u884C\u8005" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-sub", children: [
          account.planetName === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "pp-pill gold", children: account.planetName }),
          account.galaxyName === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "pp-pill", children: [
            "\u661F\u7CFB \xB7 ",
            account.galaxyName
          ] }),
          account.regionName === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "pp-pill sky", children: account.regionName })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-uid", children: [
          "UID ",
          account.uid
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-stats", children: metrics.map((item) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-stat", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-stat-label", children: item.label }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-stat-value", children: [
          item.value,
          item.suffix !== void 0 && item.value !== "\u2014" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("small", { children: item.suffix }) : null
        ] })
      ] }, item.label)) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-row", style: { justifyContent: "flex-end", padding: "0 16px 12px", gap: 8 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "pp-link", onClick: onRefresh, disabled: busy, children: busy ? "\u5237\u65B0\u4E2D\u2026" : "\u5237\u65B0\u6863\u6848" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "pp-link", onClick: onLogout, children: "\u89E3\u9664\u7ED1\u5B9A" })
      ] })
    ] }),
    codex === null ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-card pp-card-pad", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(SectionTitle, { title: "\u4E07\u8C61\u6536\u85CF" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-muted", style: { color: "#7A6550" }, children: degradedOf("index")?.message ?? "\u6682\u65F6\u8BFB\u4E0D\u5230\u6536\u85CF\u8FDB\u5EA6\u3002" })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-codex-score", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-stat-label", children: "\u4E07\u8C61\u6536\u85CF" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-codex-num", children: [
            num(codex.score),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("small", { children: "\u5206" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-codex-meta", children: codex.cur !== void 0 && codex.total !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
          "\u5DF2\u6536\u5F55 ",
          codex.cur,
          " / ",
          codex.total,
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("br", {}),
          "\u5B8C\u6210\u5EA6 ",
          codex.percent ?? Math.round(codex.cur / Math.max(codex.total, 1) * 100),
          "%"
        ] }) : "\u6536\u85CF\u8FDB\u5EA6\u5C1A\u672A\u516C\u5F00" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-bars", children: codex.categories.map((category) => {
        const percent = category.cur !== void 0 && category.total !== void 0 && category.total > 0 ? Math.min(100, Math.round(category.cur / category.total * 100)) : void 0;
        return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-bar-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "pp-bar-name", children: category.name }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "pp-bar-num", children: [
            category.cur ?? "\u2014",
            " / ",
            category.total ?? "\u2014"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-bar-track", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-bar-fill", style: { width: `${percent ?? 0}%` } }) })
        ] }, category.name);
      }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-card pp-card-pad", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(SectionTitle, { title: "\u5947\u5B63\u53CB\u90BB", note: companions.count === void 0 ? void 0 : `\u5171 ${companions.count} \u4F4D` }),
      companions.items.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-muted", style: { color: "#7A6550" }, children: degradedOf("index")?.message ?? "\u8FD8\u6CA1\u6709\u9047\u89C1\u7684\u53CB\u90BB\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-chips", children: [
        companions.items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "pp-chip", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "pp-chip-initial", children: item.icon === void 0 ? initialOf(item.name) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("img", { src: item.icon, alt: "", referrerPolicy: "no-referrer" }) }),
          item.name ?? "\u795E\u79D8\u53CB\u90BB",
          item.level === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "pp-chip-lv", children: [
            "\u597D\u611F ",
            item.level
          ] })
        ] }, item.id === "" ? String(item.name) : item.id)),
        companions.count !== void 0 && companions.count > companions.items.length ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "pp-chip more", children: [
          "+",
          companions.count - companions.items.length
        ] }) : null
      ] })
    ] }),
    card !== null && extraCardStats.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-card pp-card-pad", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(SectionTitle, { title: "\u6218\u7EE9\u5361", note: card.level === void 0 ? void 0 : `\u7B49\u7EA7 ${card.level}` }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-cardgrid", children: extraCardStats.map((item) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-mini", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-mini-label", children: item.label }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-mini-value", children: item.value })
      ] }, item.label)) })
    ] }) : null,
    degraded.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "pp-card pp-card-pad", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "pp-notice", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u25D4" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: degraded.map((item) => item.message).join("\uFF1B") })
    ] }) }) : null
  ] });
}

// src/client/assistant-notice.tsx
var import_react = require("react");
var import_jsx_runtime3 = require("react/jsx-runtime");
var STAGE_MESSAGES = {
  directory: "\u65E0\u6CD5\u521B\u5EFA\u6216\u8BBF\u95EE\u5DE5\u4F5C\u533A\u76EE\u5F55",
  registry: "\u5F53\u524D\u73AF\u5883\u6CA1\u6709\u53EF\u7528\u7684\u5DE5\u4F5C\u533A\u670D\u52A1",
  create: "\u521B\u5EFA\u5DE5\u4F5C\u533A\u5931\u8D25",
  title: "\u8BBE\u7F6E\u5DE5\u4F5C\u533A\u6807\u9898\u5931\u8D25",
  instructions: "\u5199\u5165 AGENTS.md \u5931\u8D25"
};
var GENERIC_MESSAGE = "\u8C37\u5730\u52A9\u7406\u5DE5\u4F5C\u533A\u6682\u65F6\u4E0D\u53EF\u7528";
var PENDING_MESSAGE = "\u8C37\u5730\u52A9\u7406\u5DE5\u4F5C\u533A\u51C6\u5907\u4E2D\u2026";
function writeLog(level, event, fields) {
  emitClientLog(level, formatClientLogLine(event, fields));
}
function assistantNoticeMessage(state2) {
  if (state2.stage !== null && state2.stage !== "") {
    const known = STAGE_MESSAGES[state2.stage];
    if (known !== void 0) return known;
  }
  if (state2.message !== null && state2.message.trim() !== "") return state2.message;
  return GENERIC_MESSAGE;
}
function hasMessage(message) {
  return message !== null && message !== void 0 && message.trim() !== "";
}
function normalizeErrorKind(kind) {
  return kind === "network" ? "network" : "server";
}
function failureState(message) {
  return {
    status: "failed",
    workspaceId: null,
    path: "",
    title: "",
    stage: null,
    message
  };
}
function resultState(result) {
  if (!result.ok) return { error: result.error };
  if (!result.state) return { error: { kind: "server", message: "\u5DE5\u4F5C\u533A\u72B6\u6001\u6570\u636E\u683C\u5F0F\u5F02\u5E38" } };
  return { state: result.state };
}
var defaultTimers2 = {
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle)
};
function createAssistantNoticeController(options = {}) {
  const transport = options.transport ?? api;
  const pollMs = options.pollMs ?? 1e3;
  const timers = options.timers ?? defaultTimers2;
  const onChange = options.onChange;
  let state2 = null;
  let busy = false;
  let started = false;
  let disposed = false;
  let polling = false;
  let timerActive = false;
  let timer = null;
  let needsStateQuery = true;
  function emit() {
    if (disposed) return;
    onChange?.({ state: state2, busy });
  }
  function clearTimer() {
    if (!timerActive) return;
    timers.clearTimeout(timer);
    timer = null;
    timerActive = false;
  }
  function stopPolling(reason) {
    if (!polling && !timerActive) return;
    clearTimer();
    polling = false;
    writeLog("info", "assistant.notice.poll", { scheduled: false, reason });
  }
  function schedulePoll() {
    if (disposed) return;
    if (timerActive) clearTimer();
    polling = true;
    writeLog("info", "assistant.notice.poll", { status: "pending", intervalMs: pollMs });
    timer = timers.setTimeout(() => {
      timer = null;
      timerActive = false;
      if (disposed) return;
      void poll();
    }, pollMs);
    timerActive = true;
  }
  function applyState(next) {
    state2 = next;
    needsStateQuery = false;
    if (next.status === "pending") {
      emit();
      schedulePoll();
      return;
    }
    stopPolling(next.status === "ready" ? "ready" : "failed");
    emit();
  }
  async function request(kind) {
    try {
      const result = kind === "state" ? await transport.assistantState() : await transport.assistantRetry();
      if (!result || typeof result !== "object") {
        return { ok: false, error: { kind: "server", message: "\u5DE5\u4F5C\u533A\u72B6\u6001\u6570\u636E\u683C\u5F0F\u5F02\u5E38" } };
      }
      return result;
    } catch (error) {
      const message = error instanceof Error && error.message.trim() !== "" ? error.message : "\u65E0\u6CD5\u8FDE\u63A5\u5230\u63D2\u4EF6\u670D\u52A1";
      return { ok: false, error: { kind: "network", message } };
    }
  }
  function applyError(error) {
    needsStateQuery = true;
    writeLog("warn", "assistant.notice.load", {
      outcome: "error",
      kind: normalizeErrorKind(error.kind),
      message: error.message
    });
    state2 = failureState(error.message);
    stopPolling("failed");
    emit();
  }
  async function load() {
    const result = await request("state");
    if (disposed) return;
    const outcome = resultState(result);
    if ("error" in outcome) {
      applyError(outcome.error);
      return;
    }
    writeLog("info", "assistant.notice.load", {
      status: outcome.state.status,
      stage: outcome.state.stage,
      workspaceId: outcome.state.workspaceId,
      hasMessage: hasMessage(outcome.state.message)
    });
    applyState(outcome.state);
  }
  async function poll() {
    if (disposed) return;
    const result = await request("state");
    if (disposed) return;
    const outcome = resultState(result);
    if ("error" in outcome) {
      applyError(outcome.error);
      return;
    }
    applyState(outcome.state);
  }
  async function start() {
    if (disposed || started) return;
    started = true;
    await load();
  }
  async function retry() {
    if (disposed || busy) return;
    const previous = state2;
    busy = true;
    emit();
    writeLog("info", "assistant.notice.retry", {
      phase: "start",
      status: previous?.status ?? null,
      stage: previous?.stage ?? null,
      workspaceId: previous?.workspaceId ?? null
    });
    const queryState = needsStateQuery;
    const result = await request(queryState ? "state" : "retry");
    if (disposed) return;
    busy = false;
    const outcome = resultState(result);
    if ("error" in outcome) {
      if (queryState) needsStateQuery = true;
      const next = failureState(outcome.error.message);
      state2 = next;
      stopPolling("failed");
      writeLog("warn", "assistant.notice.retry", {
        phase: "result",
        status: next.status,
        stage: next.stage,
        workspaceId: next.workspaceId,
        outcome: "error",
        kind: normalizeErrorKind(outcome.error.kind),
        message: outcome.error.message
      });
      emit();
      return;
    }
    needsStateQuery = false;
    writeLog("info", "assistant.notice.retry", {
      phase: "result",
      status: outcome.state.status,
      stage: outcome.state.stage,
      workspaceId: outcome.state.workspaceId,
      outcome: "ok"
    });
    applyState(outcome.state);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (polling || timerActive) stopPolling("disposed");
    else clearTimer();
    writeLog("info", "assistant.notice.dispose", { cleared: true });
  }
  return {
    start,
    retry,
    dispose,
    getSnapshot: () => ({ state: state2, busy })
  };
}
var noticeStyle = {
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: "8px 12px",
  margin: "0 0 8px",
  padding: "8px 12px",
  borderRadius: "10px",
  border: "1px solid rgba(232, 170, 80, 0.35)",
  background: "rgba(232, 170, 80, 0.12)",
  color: "inherit",
  fontSize: "12px",
  lineHeight: 1.5
};
var pendingStyle = {
  ...noticeStyle,
  border: "1px solid rgba(128, 128, 128, 0.25)",
  background: "rgba(128, 128, 128, 0.08)",
  opacity: 0.85
};
var retryButtonStyle = {
  padding: "2px 10px",
  borderRadius: "999px",
  border: "1px solid currentColor",
  background: "transparent",
  color: "inherit",
  font: "inherit",
  cursor: "pointer"
};
function AssistantNoticeView({
  state: state2,
  busy = false,
  onRetry
}) {
  if (state2 === null || state2.status === "ready") return null;
  if (state2.status === "pending") {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { role: "status", "aria-live": "polite", style: pendingStyle, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: PENDING_MESSAGE }) });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { role: "alert", "aria-live": "polite", style: noticeStyle, children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: assistantNoticeMessage(state2) }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      "button",
      {
        type: "button",
        disabled: busy,
        onClick: () => onRetry?.(),
        style: retryButtonStyle,
        children: busy ? "\u6B63\u5728\u91CD\u8BD5\u2026" : "\u91CD\u8BD5"
      }
    )
  ] });
}
function AssistantNotice() {
  const [snapshot, setSnapshot] = (0, import_react.useState)({ state: null, busy: false });
  const controllerRef = (0, import_react.useRef)(null);
  (0, import_react.useEffect)(() => {
    const controller = createAssistantNoticeController({
      transport: api,
      onChange: (next) => setSnapshot(next)
    });
    controllerRef.current = controller;
    void controller.start();
    return () => {
      controllerRef.current = null;
      controller.dispose();
    };
  }, []);
  const handleRetry = (0, import_react.useCallback)(() => {
    void controllerRef.current?.retry();
  }, []);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { "data-petit-planet-assistant-notice": "", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(AssistantNoticeView, { state: snapshot.state, busy: snapshot.busy, onRetry: handleRetry }) });
}

// src/client/bind-view.tsx
var import_react2 = require("react");
var import_jsx_runtime4 = require("react/jsx-runtime");
var POLL_MS = 1600;
function BindView({ onBound }) {
  const [qr, setQr] = (0, import_react2.useState)(null);
  const [phase, setPhase] = (0, import_react2.useState)("loading");
  const [message, setMessage] = (0, import_react2.useState)("");
  const [showCookie, setShowCookie] = (0, import_react2.useState)(false);
  const [cookie, setCookie] = (0, import_react2.useState)("");
  const [submitting, setSubmitting] = (0, import_react2.useState)(false);
  const [cookieError, setCookieError] = (0, import_react2.useState)("");
  const ticketRef = (0, import_react2.useRef)("");
  const mounted = (0, import_react2.useRef)(true);
  (0, import_react2.useEffect)(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const start = (0, import_react2.useCallback)(async () => {
    setPhase("loading");
    setMessage("");
    const result = await api.qrCreate();
    if (!mounted.current) return;
    if (!result.ok) {
      setPhase("error");
      setMessage(result.error.message);
      return;
    }
    ticketRef.current = result.ticket;
    setQr(result);
    setPhase("ready");
  }, []);
  (0, import_react2.useEffect)(() => {
    void start();
  }, [start]);
  (0, import_react2.useEffect)(() => {
    if (phase !== "ready" && phase !== "scanned") return;
    let cancelled = false;
    const timer = setInterval(async () => {
      const ticket = ticketRef.current;
      if (ticket === "") return;
      const result = await api.qrPoll(ticket);
      if (cancelled || !mounted.current) return;
      if (!result.ok) {
        setPhase("error");
        setMessage(result.error.message);
        return;
      }
      if (result.state === "confirmed") {
        if (result.account) onBound(result.account);
        return;
      }
      if (result.state === "scanned") {
        setPhase("scanned");
        setMessage("\u5DF2\u626B\u7801\uFF0C\u8BF7\u5728\u624B\u673A\u4E0A\u786E\u8BA4\u767B\u5F55");
        return;
      }
      if (result.state === "expired") {
        setPhase("expired");
        setMessage(result.message ?? "\u4E8C\u7EF4\u7801\u5DF2\u8FC7\u671F");
        return;
      }
      if (result.state === "error") {
        setPhase("error");
        setMessage(result.message ?? "\u767B\u5F55\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
      }
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [phase, onBound]);
  async function submitCookie() {
    if (submitting) return;
    if (cookie.trim() === "") {
      setCookieError("\u8BF7\u7C98\u8D34\u5305\u542B ltuid \u4E0E ltoken \u7684 Cookie");
      return;
    }
    setSubmitting(true);
    setCookieError("");
    const result = await api.bindCookie(cookie.trim());
    setSubmitting(false);
    if (!mounted.current) return;
    if (!result.ok) {
      setCookieError(result.error.message);
      return;
    }
    onBound(result.account);
  }
  if (phase === "loading" && qr === null) return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(Spinner, {});
  const dim = phase === "expired" || phase === "error";
  const veilLabel = phase === "expired" ? "\u5DF2\u8FC7\u671F\uFF0C\u70B9\u51FB\u5237\u65B0" : phase === "error" ? "\u51FA\u9519\u4E86\uFF0C\u70B9\u51FB\u91CD\u8BD5" : "";
  const statusTone = phase === "scanned" ? "ok" : phase === "error" || phase === "expired" ? "bad" : void 0;
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "pp-bind-wrap pp-fade", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "pp-card pp-bind", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "pp-bind-title", children: "\u7528\u7C73\u6E38\u793E\u626B\u4E00\u626B" }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "pp-bind-sub", children: "\u6253\u5F00\u7C73\u6E38\u793E App \u53F3\u4E0A\u89D2\u7684\u626B\u4E00\u626B\uFF0C\u786E\u8BA4\u540E\u5373\u53EF\u8BFB\u53D6\u4F60\u5728\u661F\u5E03\u8C37\u5730\u7684\u6863\u6848\u3002" }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        "div",
        {
          className: "pp-qr-wrap pp-qr-veil",
          "data-dim": dim,
          "data-label": veilLabel,
          onClick: dim ? () => void start() : void 0,
          style: dim ? { cursor: "pointer" } : void 0,
          children: qr === null ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "pp-qr" }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("img", { className: "pp-qr", src: qr.qrDataUrl, alt: "\u7C73\u6E38\u793E\u767B\u5F55\u4E8C\u7EF4\u7801" })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "pp-bind-status", "data-tone": statusTone, children: message !== "" ? message : phase === "ready" ? "\u7B49\u5F85\u626B\u7801\u2026" : "\u6B63\u5728\u751F\u6210\u4E8C\u7EF4\u7801\u2026" }),
      dim || phase === "scanned" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "pp-row", style: { justifyContent: "center" }, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", className: "pp-btn", onClick: () => void start(), disabled: phase === "loading", children: dim ? "\u91CD\u65B0\u751F\u6210\u4E8C\u7EF4\u7801" : "\u6362\u4E00\u5F20\u4E8C\u7EF4\u7801" }) }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { style: { marginTop: 14 }, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", className: "pp-link", onClick: () => setShowCookie((value) => !value), children: showCookie ? "\u6536\u8D77\u624B\u52A8\u7ED1\u5B9A" : "\u626B\u7801\u4E0D\u65B9\u4FBF\uFF1F\u624B\u52A8\u586B\u5199 Cookie" }) }),
      showCookie ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "pp-cookie pp-fade", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
          "textarea",
          {
            className: "pp-textarea",
            placeholder: "\u7C98\u8D34\u6D4F\u89C8\u5668\u91CC www.miyoushe.com \u7684 Cookie\uFF0C\u9700\u8981\u5305\u542B ltuid \u4E0E ltoken",
            value: cookie,
            onChange: (event) => setCookie(event.target.value),
            spellCheck: false
          }
        ),
        cookieError === "" ? null : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "pp-error", children: cookieError }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "pp-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", className: "pp-btn", disabled: submitting, onClick: () => void submitCookie(), children: submitting ? "\u9A8C\u8BC1\u4E2D\u2026" : "\u9A8C\u8BC1\u5E76\u7ED1\u5B9A" }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "pp-muted", style: { fontSize: 11 }, children: "Cookie \u53EA\u4FDD\u5B58\u5728\u672C\u673A DSH \u51ED\u636E\u91CC" })
        ] })
      ] }) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "pp-bind-foot", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("img", { src: LOGO_DATA_URL, alt: "\u661F\u5E03\u8C37\u5730" }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { children: "\u5728\u661F\u7403\u4E0A\uFF0C\u6162\u6162\u751F\u6D3B" })
    ] })
  ] });
}

// src/client/codex/CodexView.tsx
var import_react3 = require("react");
var import_jsx_runtime5 = require("react/jsx-runtime");
var QUALITY_COLORS = {
  \u5E7B\u5F69: "#B388EB",
  \u91D1: "#D9A13B",
  \u7D2B: "#9A6FD0",
  \u84DD: "#5E8FC7",
  \u7EFF: "#6B9C6E",
  \u767D: "#B4A996"
};
var DEFAULT_QUALITY_COLOR = QUALITY_COLORS["\u767D"] ?? "#B4A996";
var SEARCH_DEBOUNCE_MS = 200;
var CATEGORY_BATCH_SIZE = 60;
var SEARCH_RESULT_LIMIT = 200;
var ALL_SUBCATEGORIES = "\u5168\u90E8";
var NEIGHBOR_CATEGORY_ID = "\u53CB\u90BB";
function normalizeQuality(quality) {
  const raw = (quality ?? "").trim();
  if (raw === "") return null;
  if (Object.hasOwn(QUALITY_COLORS, raw)) return raw;
  if (raw.endsWith("\u8272")) {
    const bare = raw.slice(0, -1);
    if (Object.hasOwn(QUALITY_COLORS, bare)) return bare;
  }
  return null;
}
function formatQuality(quality) {
  const label = (quality ?? "").trim();
  const key = normalizeQuality(label);
  if (key === null) {
    return { key: null, label: label === "" ? "\u672A\u6807\u6CE8" : label, color: DEFAULT_QUALITY_COLOR };
  }
  return { key, label: label === "" ? key : label, color: QUALITY_COLORS[key] ?? DEFAULT_QUALITY_COLOR };
}
function qualityStyle(quality) {
  if (quality.key === "\u5E7B\u5F69") {
    return {
      background: "linear-gradient(135deg,#8FD3E8 0%,#B388EB 34%,#F5C84B 68%,#E1624A 100%)",
      borderColor: "rgba(255,253,246,.62)",
      color: "#FFFDF6"
    };
  }
  const ink = readableInk(quality.color);
  return {
    background: quality.color,
    borderColor: "rgba(255,253,246,.55)",
    color: ink,
    textShadow: ink === "#3A2E22" ? "none" : "0 1px 1px rgba(58,46,34,.28)"
  };
}
function readableInk(hex) {
  const value = hex.replace("#", "");
  if (value.length !== 6) return "#FFFDF6";
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  if (Number.isNaN(red) || Number.isNaN(green) || Number.isNaN(blue)) return "#FFFDF6";
  return (red * 299 + green * 587 + blue * 114) / 1e3 > 150 ? "#3A2E22" : "#FFFDF6";
}
function initialOf2(name2) {
  const chars = Array.from((name2 ?? "").trim());
  return chars.length > 0 ? chars[0] ?? "?" : "?";
}
function subcategoryName(subcategory) {
  return typeof subcategory === "string" ? subcategory : subcategory.name;
}
function isNeighborCategory(category) {
  return category.id === NEIGHBOR_CATEGORY_ID || category.name === NEIGHBOR_CATEGORY_ID;
}
function countText(category, catalog) {
  const unit = isNeighborCategory(category) ? "\u4F4D" : "\u4EF6";
  const count = typeof category.count === "number" ? category.count : isNeighborCategory(category) ? catalog.neighbors.length : catalog.items.filter((item) => item.category === category.id).length;
  return `${count} ${unit}`;
}
function totalText(catalog) {
  const total = catalog.items.length + catalog.neighbors.length;
  return `${total} \u6761\u6536\u85CF`;
}
function priceText(price) {
  if (price === null || price === void 0) return null;
  if (!Number.isFinite(price.amount) || typeof price.currency !== "string" || price.currency.trim() === "") return null;
  return `${price.amount} ${price.currency}`;
}
function dataSourceTime(catalog) {
  return catalog.overlay?.snapshotFetchedAt ?? catalog.overlay?.generatedAt ?? catalog.generatedAt ?? null;
}
function dataSourceText(catalog) {
  const sources = Array.isArray(catalog.dataSources) ? catalog.dataSources.map((source) => source && typeof source.label === "string" ? source.label.trim() : "").filter(Boolean) : [];
  if (sources.length > 0) return `\u6570\u636E\u6765\u6E90\uFF1A${sources.join("\uFF1B")}\u3002`;
  return typeof catalog.source === "string" && catalog.source.trim() !== "" ? `\u6570\u636E\u6765\u6E90\uFF1A${catalog.source.trim()}\u3002` : null;
}
function dataStatusText(catalog) {
  const overlay = catalog.overlay;
  if (overlay?.state === "invalid") {
    const reason = overlay.reason || overlay.warning;
    return `\u672C\u5730\u8986\u76D6\u5FEB\u7167\u65E0\u6548\uFF0C\u5DF2\u56DE\u9000\u968F\u5305\u57FA\u7EBF${reason ? `\uFF08${reason}\uFF09` : ""}\u3002`;
  }
  if (overlay?.applied === true) {
    const added = Number.isFinite(overlay.added) ? `\u65B0\u589E ${overlay.added} \u6761` : "";
    const updated = Number.isFinite(overlay.updated) ? `\u66F4\u65B0 ${overlay.updated} \u6761` : "";
    const parts = [added, updated].filter(Boolean).join("\uFF0C");
    const last = overlay.lastSuccessAt ? `\uFF0C\u4E0A\u6B21\u6210\u529F ${overlay.lastSuccessAt}` : "";
    return `\u672C\u5730\u8986\u76D6\u5FEB\u7167\uFF1A\u751F\u6548\u4E2D${parts ? `\uFF08${parts}\uFF09` : ""}${last}\u3002`;
  }
  return "\u672C\u5730\u8986\u76D6\u5FEB\u7167\uFF1A\u672A\u542F\u7528\uFF08\u5F53\u524D\u4F7F\u7528\u968F\u5305\u57FA\u7EBF\uFF09\u3002";
}
function DataStatus(props) {
  const { catalog } = props;
  const sourceTime = dataSourceTime(catalog);
  const sourceText = dataSourceText(catalog);
  const overlay = catalog.overlay;
  const state2 = overlay?.applied === true ? "applied" : overlay?.state ?? "none";
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
    "p",
    {
      className: "pp-codex-datastatus",
      "data-codex-data-status": "view",
      "data-codex-overlay-state": state2,
      "data-codex-source-time": sourceTime ?? void 0,
      children: [
        sourceText === null ? null : `${sourceText}`,
        sourceTime === null ? null : `\u6570\u636E\u6765\u6E90\u65F6\u95F4\uFF1A${sourceTime}\u3002`,
        dataStatusText(catalog)
      ]
    }
  );
}
function categoryIcon(catalog, category) {
  if (isNeighborCategory(category)) {
    return { src: catalog.neighbors.find((neighbor) => neighbor.avatar !== "")?.avatar, quality: void 0 };
  }
  const item = catalog.items.find((entry) => entry.category === category.id && entry.icon !== "");
  return { src: item?.icon, quality: item?.quality };
}
function itemMatches(item, needle) {
  if (item.name.toLowerCase().includes(needle)) return true;
  if (Array.isArray(item.aliases) && item.aliases.some((alias) => alias.toLowerCase().includes(needle))) return true;
  if (item.recipe === void 0) return false;
  const slots = Array.isArray(item.recipe.slots) ? item.recipe.slots : [];
  return slots.some(
    (slot) => slot.text.toLowerCase().includes(needle) || Array.isArray(slot.names) && slot.names.some((name2) => name2.toLowerCase().includes(needle))
  );
}
function searchCatalog(catalog, term) {
  const needle = term.trim().toLowerCase();
  if (needle === "") return [];
  const hits = [];
  for (const item of catalog.items) {
    if (itemMatches(item, needle)) {
      hits.push({
        kind: "item",
        id: item.id,
        name: item.name,
        meta: `${item.category} \xB7 ${item.subcategory}`,
        icon: item.icon,
        quality: item.quality
      });
    }
  }
  for (const neighbor of catalog.neighbors) {
    if (neighbor.name.toLowerCase().includes(needle)) {
      hits.push({
        kind: "neighbor",
        id: neighbor.id,
        name: neighbor.name,
        meta: [NEIGHBOR_CATEGORY_ID, neighbor.job].filter(Boolean).join(" \xB7 "),
        icon: neighbor.avatar,
        quality: void 0
      });
    }
  }
  return hits;
}
function CodexImage(props) {
  const [broken, setBroken] = (0, import_react3.useState)(false);
  const source = (props.src ?? "").trim();
  const className = `pp-codex-img${props.className === void 0 ? "" : ` ${props.className}`}`;
  if (source === "" || broken) {
    const tint = props.fallbackColor ?? formatQuality(props.quality).color;
    return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      "span",
      {
        className: `${className} pp-codex-imgfb`,
        style: { background: tint },
        role: "img",
        "aria-label": props.alt ?? props.name,
        children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { "aria-hidden": "true", children: initialOf2(props.name) })
      }
    );
  }
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
    "img",
    {
      className,
      src: source,
      alt: props.alt ?? props.name,
      loading: "lazy",
      referrerPolicy: "no-referrer",
      onError: () => setBroken(true)
    }
  );
}
function EmptyState(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-empty", "data-codex-empty": props.kind, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "pp-codex-empty-mark", "aria-hidden": "true", children: "\u25C7" }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-empty-title", children: props.title }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-empty-hint", children: props.hint })
  ] });
}
var ZONE_TONE = {
  h83: "#7FA86A",
  h84: "#7FB6D6",
  t31: "#D9A24A"
};
function Distribution(props) {
  const { locations } = props;
  const regions = Array.isArray(locations.regions) ? locations.regions : [];
  const islands = Array.isArray(locations.islands) ? locations.islands : [];
  const condition = locations.condition;
  const season = locations.season;
  const appearance = locations.appearance;
  const appearanceChips = [
    ...appearance?.times ?? [],
    ...appearance?.weathers ?? [],
    ...appearance?.seasons ?? []
  ];
  const empty = regions.length === 0 && islands.length === 0 && locations.note === void 0 && condition === void 0 && season === void 0 && appearanceChips.length === 0;
  if (empty) return null;
  const hasIslands = islands.length > 0;
  const hasGate = condition !== void 0 || season !== void 0;
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
    "section",
    {
      className: "pp-codex-dist",
      "data-codex-dist": hasIslands ? "islands" : locations.note === void 0 ? "condition" : "region",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-dist-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h3", { className: "pp-codex-sec", children: "\u5206\u5E03" }),
          regions.length === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "pp-codex-dist-regions", children: regions.map((region) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-dist-region", children: region }, region)) })
        ] }),
        condition === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("p", { className: "pp-codex-dist-gate", "data-codex-condition": condition.value, title: condition.hint, children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("b", { children: condition.badge }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: "\u666E\u901A\u5C9B\u5C7F\u9047\u4E0D\u5230\u8FD9\u4E2A\u989C\u8272" })
        ] }),
        season === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("p", { className: "pp-codex-dist-gate pp-codex-dist-season", "data-codex-season": season.value, title: season.hint, children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("b", { children: season.badge }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { children: [
            "\u53EA\u5728 ",
            season.label,
            " \u7684\u661F\u5C7F\u4E0A\u51FA\u73B0"
          ] })
        ] }),
        islands.length === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("ul", { className: "pp-codex-dist-islands", children: islands.map((island) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
          "li",
          {
            className: "pp-codex-dist-island",
            style: { "--pp-zone": ZONE_TONE[island.zone] ?? "#D3BC8E" },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("i", { "aria-hidden": "true" }),
              island.name
            ]
          },
          `${island.zone}-${island.name}`
        )) }),
        appearanceChips.length === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-dist-appear", "data-codex-appear": "true", children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-dist-appear-label", children: "\u51FA\u73B0\u6761\u4EF6" }),
          appearanceChips.map((chip) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-dist-appear-chip", children: chip }, chip))
        ] }),
        locations.note === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-dist-note", children: locations.note }),
        hasGate ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-dist-legend", children: "\u4E30\u5BCC / \u4E30\u9976\u4E4B\u5C7F\u662F\u767B\u5C9B\u65F6\u968F\u673A\u89E6\u53D1\u7684\u7A00\u6709\u72B6\u6001\uFF0C\u4E0D\u662F\u56FA\u5B9A\u4EA7\u5730\u3002" }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-dist-source", children: hasIslands || locations.note !== void 0 ? "\u793E\u533A\u6574\u7406\u7684\u661F\u5C7F\u4EA7\u51FA\uFF0C\u7248\u672C\u5DEE\u5F02\u4EE5\u6E38\u620F\u5185\u4E3A\u51C6" : "\u793E\u533A\u6574\u7406\u7684\u51FA\u6CA1\u6761\u4EF6\uFF0C\u7248\u672C\u5DEE\u5F02\u4EE5\u6E38\u620F\u5185\u4E3A\u51C6" })
      ]
    }
  );
}
var GROW_SOURCE_LABEL = {
  seed: "\u661F\u7403\u82B1 \xB7 \u79CD\u5B50",
  islet: "\u661F\u6D77\u82B1 \xB7 \u79CD\u5B50",
  hybrid: "\u6742\u4EA4\u83B7\u5F97"
};
function Growth(props) {
  const { growth } = props;
  const stages = Array.isArray(growth.stages) ? growth.stages : [];
  if (stages.length === 0) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("section", { className: "pp-codex-growth", "data-codex-growth": growth.source, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-grow-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h3", { className: "pp-codex-sec", children: "\u751F\u957F\u8FC7\u7A0B" }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-grow-badges", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-grow-badge", children: GROW_SOURCE_LABEL[growth.source] }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "pp-codex-grow-badge pp-codex-grow-days", children: [
          "\u6210\u719F ",
          growth.maturityDays,
          " \u5929"
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("ol", { className: "pp-codex-grow-steps", children: [
      stages.map((stage, index) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("li", { className: "pp-codex-grow-step", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-grow-pill", children: stage }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("i", { className: "pp-codex-grow-arrow", "aria-hidden": "true", children: "\u2192" })
      ] }, `${stage}-${index}`)),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("li", { className: "pp-codex-grow-step pp-codex-grow-step-final", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-grow-harvest", children: growth.harvest }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-grow-pill pp-codex-grow-pill-final", children: props.name })
      ] })
    ] }),
    growth.note === null ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-grow-note", children: growth.note }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-grow-hint", children: "\u56FE\u9274\u6536\u5F55\u7684\u662F\u91C7\u6458\u540E\u7684\u82B1\u6735\uFF1B\u82B1\u682A\u7559\u5728\u539F\u5730\u8FD8\u80FD\u7EE7\u7EED\u5F00\u82B1\u3002" })
  ] });
}
var APPEARANCE_FACT_LABELS = /* @__PURE__ */ new Set(["\u6D3B\u8DC3\u5B63\u8282", "\u51FA\u6CA1\u65F6\u95F4", "\u6D3B\u8DC3\u5929\u6C14"]);
function Recipe(props) {
  const slots = Array.isArray(props.recipe.slots) ? props.recipe.slots : [];
  if (slots.length === 0) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("section", { className: "pp-codex-recipe", "data-codex-recipe": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-recipe-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h3", { className: "pp-codex-sec", children: "\u70F9\u996A\u539F\u6599" }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "pp-codex-recipe-count", children: [
        slots.length,
        " \u4E2A\u69FD\u4F4D"
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("ul", { className: "pp-codex-recipe-slots", children: slots.map((slot, index) => {
      const quality = formatQuality(slot.quality);
      const key = quality.key;
      return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        "li",
        {
          className: "pp-codex-recipe-slot",
          "data-codex-slot-quality": key ?? "any",
          style: key === null ? void 0 : { "--pp-slot-color": quality.color },
          children: slot.text
        },
        `${slot.text}-${index}`
      );
    }) }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-recipe-source", children: "\u914D\u65B9\u6765\u81EA BWIKI / planet_wiki 1.0 \u516C\u6D4B\u56FE\u9274\uFF08\u793E\u533A\u6574\u7406\uFF09\uFF0C\u7248\u672C\u5DEE\u5F02\u4EE5\u6E38\u620F\u5185\u4E3A\u51C6" })
  ] });
}
function ItemEntry(props) {
  const { item } = props;
  const quality = formatQuality(item.quality);
  const description = typeof item.description === "string" ? item.description.trim() : "";
  const hasAppearance = item.locations?.appearance !== void 0;
  const facts = hasAppearance ? item.facts.filter((fact) => !APPEARANCE_FACT_LABELS.has(fact.label)) : item.facts;
  const prices = [
    { key: "purchase", label: "\u8D2D\u4E70\u4EF7", value: priceText(item.purchasePrice) },
    { key: "sell", label: "\u552E\u4EF7", value: priceText(item.sellPrice) }
  ].filter((entry) => entry.value !== null);
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("article", { className: "pp-codex-entry", "data-codex-entry": item.id, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-herocard", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        CodexImage,
        {
          className: "pp-codex-heroimg",
          src: item.icon,
          name: item.name,
          quality: item.quality,
          alt: item.name
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h2", { className: "pp-codex-entryname", children: item.name }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-badges", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "span",
          {
            className: "pp-codex-qbadge",
            style: qualityStyle(quality),
            "data-codex-quality": quality.key ?? "unknown",
            children: quality.label
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-tag", children: item.category }),
        item.subcategory === "" ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-tag", children: item.subcategory })
      ] })
    ] }),
    description === "" ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-desc", children: description }),
    prices.length === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h3", { className: "pp-codex-sec", children: "\u4EF7\u683C" }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dl", { className: "pp-codex-prices", "data-codex-prices": "item", children: prices.map((price) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-price", "data-codex-price": price.key, children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dt", { children: price.label }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dd", { children: price.value })
      ] }, price.key)) })
    ] }),
    facts.length === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h3", { className: "pp-codex-sec", children: "\u6761\u76EE\u6863\u6848" }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dl", { className: "pp-codex-facts", "data-codex-facts": "item", children: facts.map((fact, index) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-fact", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dt", { children: fact.label }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dd", { children: fact.value })
      ] }, `${fact.label}-${index}`)) })
    ] }),
    item.recipe === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Recipe, { recipe: item.recipe }),
    item.growth === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Growth, { growth: item.growth, name: item.name }),
    item.locations === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Distribution, { locations: item.locations })
  ] });
}
function NeighborEntry(props) {
  const { neighbor } = props;
  const gifts = neighbor.giftGuide === void 0 ? [] : Object.entries(neighbor.giftGuide);
  const likes = Array.isArray(neighbor.likes) ? neighbor.likes : [];
  const hasIntro = (neighbor.introTitle ?? "") !== "" || (neighbor.introText ?? "") !== "";
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("article", { className: "pp-codex-entry", "data-codex-entry": neighbor.id, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-herocard pp-codex-herocard-neighbor", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        CodexImage,
        {
          className: "pp-codex-heroimg",
          src: neighbor.portrait || neighbor.avatar,
          name: neighbor.name,
          fallbackColor: "#8FD3E8",
          alt: neighbor.name
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h2", { className: "pp-codex-entryname", children: neighbor.name }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-badges", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-qbadge pp-codex-qbadge-neighbor", children: NEIGHBOR_CATEGORY_ID }),
        neighbor.job === "" ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-tag", children: neighbor.job })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h3", { className: "pp-codex-sec", children: "\u53CB\u90BB\u6863\u6848" }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("dl", { className: "pp-codex-facts", "data-codex-facts": "neighbor", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-fact", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dt", { children: "\u751F\u65E5" }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dd", { children: neighbor.birthday === "" ? "\u2014" : neighbor.birthday })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-fact", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dt", { children: "\u804C\u4E1A" }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dd", { children: neighbor.job === "" ? "\u2014" : neighbor.job })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-fact", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dt", { children: "\u6765\u5386" }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dd", { children: neighbor.origin === "" ? "\u2014" : neighbor.origin })
      ] })
    ] }),
    hasIntro ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h3", { className: "pp-codex-sec", children: "\u4ECB\u7ECD" }),
      neighbor.introTitle === void 0 || neighbor.introTitle === "" ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-intro-title", children: neighbor.introTitle }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-desc", children: neighbor.introText })
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h3", { className: "pp-codex-sec", children: "\u559C\u597D\u793C\u7269" }),
    gifts.length === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dl", { className: "pp-codex-gifts", children: gifts.map(([label, value]) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-gift", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dt", { children: label }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("dd", { children: value })
    ] }, label)) }),
    likes.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-note", children: "\u6682\u65F6\u6CA1\u6709\u8BB0\u5F55\u559C\u597D\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "pp-codex-likes", children: likes.map((like, index) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-like", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        CodexImage,
        {
          className: "pp-codex-likeicon",
          src: like.icon,
          name: like.name,
          fallbackColor: "#D3BC8E",
          alt: like.name
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-likemain", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "pp-codex-likename", children: like.name }),
        like.detail === void 0 || like.detail === "" ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-likedetail", children: like.detail })
      ] })
    ] }, `${like.name}-${index}`)) })
  ] });
}
function CodexView(props) {
  const { catalog, progress, onExit, initial } = props;
  const categories = (0, import_react3.useMemo)(() => catalog.categories ?? [], [catalog.categories]);
  const [view, setView] = (0, import_react3.useState)(initial?.view ?? "index");
  const [categoryId, setCategoryId] = (0, import_react3.useState)(initial?.categoryId ?? null);
  const [subcategory, setSubcategory] = (0, import_react3.useState)(ALL_SUBCATEGORIES);
  const [limit, setLimit] = (0, import_react3.useState)(CATEGORY_BATCH_SIZE);
  const [entryId, setEntryId] = (0, import_react3.useState)(initial?.entryId ?? null);
  const [entryFrom, setEntryFrom] = (0, import_react3.useState)("index");
  const [query, setQuery] = (0, import_react3.useState)(initial?.search ?? "");
  const [settledQuery, setSettledQuery] = (0, import_react3.useState)((initial?.search ?? "").trim());
  const sentinelRef = (0, import_react3.useRef)(null);
  const scrollRef = (0, import_react3.useRef)(null);
  const scrollMemory = (0, import_react3.useRef)(/* @__PURE__ */ new Map());
  (0, import_react3.useEffect)(() => {
    const term = query.trim();
    if (term === settledQuery) return;
    const timer = setTimeout(() => setSettledQuery(term), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, settledQuery]);
  const activeCategory = (0, import_react3.useMemo)(
    () => categories.find((category) => category.id === categoryId) ?? categories[0],
    [categories, categoryId]
  );
  const neighborMode = activeCategory !== void 0 && isNeighborCategory(activeCategory);
  const searchHits = (0, import_react3.useMemo)(() => searchCatalog(catalog, settledQuery), [catalog, settledQuery]);
  const searchActive = view !== "entry" && settledQuery !== "";
  const subcategories = (0, import_react3.useMemo)(() => {
    if (activeCategory === void 0 || neighborMode) return [];
    return (activeCategory.subcategories ?? []).map(subcategoryName);
  }, [activeCategory, neighborMode]);
  const tileEntries = (0, import_react3.useMemo)(() => {
    if (activeCategory === void 0) return [];
    if (neighborMode) {
      return catalog.neighbors.map((neighbor) => ({
        kind: "neighbor",
        id: neighbor.id,
        name: neighbor.name,
        meta: neighbor.job,
        icon: neighbor.avatar,
        quality: void 0
      }));
    }
    return catalog.items.filter((item) => item.category === activeCategory.id).filter((item) => subcategory === ALL_SUBCATEGORIES || item.subcategory === subcategory).map((item) => ({
      kind: "item",
      id: item.id,
      name: item.name,
      meta: item.subcategory,
      icon: item.icon,
      quality: item.quality
    }));
  }, [activeCategory, catalog.items, catalog.neighbors, neighborMode, subcategory]);
  const visibleEntries = tileEntries.slice(0, limit);
  const hasMore = visibleEntries.length < tileEntries.length;
  const scrollKey = view === "index" ? "index::" : `${view}:${activeCategory?.id ?? categoryId ?? ""}:${subcategory}`;
  (0, import_react3.useLayoutEffect)(() => {
    if (view === "entry") return;
    const node = scrollRef.current;
    if (node === null) return;
    node.scrollTop = scrollMemory.current.get(scrollKey) ?? 0;
  }, [scrollKey, view]);
  (0, import_react3.useEffect)(() => {
    if (!hasMore) return;
    const node = sentinelRef.current;
    if (node === null) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setLimit((current) => current + CATEGORY_BATCH_SIZE);
        }
      },
      { root: scrollRef.current, rootMargin: "240px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, view, activeCategory?.id, subcategory, searchActive, visibleEntries.length]);
  const selectedItem = (0, import_react3.useMemo)(
    () => entryId === null ? void 0 : catalog.items.find((item) => item.id === entryId),
    [catalog.items, entryId]
  );
  const selectedNeighbor = (0, import_react3.useMemo)(
    () => entryId === null ? void 0 : catalog.neighbors.find((neighbor) => neighbor.id === entryId),
    [catalog.neighbors, entryId]
  );
  function openCategory(id) {
    rememberScroll();
    setCategoryId(id);
    setSubcategory(ALL_SUBCATEGORIES);
    setLimit(CATEGORY_BATCH_SIZE);
    setView("category");
  }
  function openEntry(kind, id, from) {
    rememberScroll();
    setEntryId(id);
    setEntryFrom(from);
    setView("entry");
  }
  function backFromEntry() {
    rememberScroll();
    if (entryFrom === "category" && categoryId !== null) {
      setView("category");
      return;
    }
    setView("index");
  }
  function backFromCategory() {
    rememberScroll();
    clearSearch();
    setView("index");
  }
  function pickSubcategory(name2) {
    rememberScroll();
    setSubcategory(name2);
    setLimit(CATEGORY_BATCH_SIZE);
  }
  function clearSearch() {
    setQuery("");
    setSettledQuery("");
  }
  function rememberScroll() {
    const node = scrollRef.current;
    if (node === null) return;
    scrollMemory.current.set(scrollKey, node.scrollTop);
  }
  const qualityOfSearchHit = (hit) => ({
    background: formatQuality(hit.quality).color
  });
  function renderIndex() {
    return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "pp-codex-grid", "data-codex-categories": true, children: categories.map((category) => {
        const icon = categoryIcon(catalog, category);
        const record = progress?.[category.id];
        const percent = record !== void 0 && record.total > 0 ? Math.max(0, Math.min(100, record.cur / record.total * 100)) : 0;
        return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
          "button",
          {
            type: "button",
            className: "pp-codex-card",
            "data-codex-category": category.id,
            "data-codex-count": typeof category.count === "number" ? category.count : void 0,
            onClick: () => openCategory(category.id),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-cardtop", children: [
                /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                  CodexImage,
                  {
                    className: "pp-codex-cardicon",
                    src: icon.src,
                    name: category.name,
                    quality: icon.quality,
                    alt: category.name
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "pp-codex-cardmeta", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-cardname", children: category.name }),
                  /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-cardcount", children: countText(category, catalog) })
                ] })
              ] }),
              record === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-cardprogress", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-cardbar", style: { width: `${percent}%` } }) }),
              record === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "pp-codex-badge", "data-codex-progress": category.id, children: [
                record.cur,
                "/",
                record.total
              ] })
            ]
          },
          category.id
        );
      }) }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("p", { className: "pp-codex-footnote", children: [
        "\u56FE\u9274\u4E3A\u672C\u5730\u5FEB\u7167\uFF0C\u5171 ",
        totalText(catalog),
        "\u3002\u9009\u62E9\u5206\u7C7B\u5F00\u59CB\u6D4F\u89C8\u3002"
      ] })
    ] });
  }
  function renderSearchResults() {
    if (searchHits.length === 0) {
      return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        EmptyState,
        {
          kind: "search",
          title: "\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684\u56FE\u9274\u6761\u76EE",
          hint: "\u8BD5\u8BD5\u66F4\u77ED\u7684\u5173\u952E\u8BCD\uFF0C\u6216\u6362\u4E00\u4E2A\u540D\u5B57\u3002\u641C\u7D22\u4F1A\u8986\u76D6\u5168\u90E8\u5206\u7C7B\u3002"
        }
      );
    }
    const shown = searchHits.slice(0, SEARCH_RESULT_LIMIT);
    return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("p", { className: "pp-codex-resultcount", children: [
        "\u5168\u90E8\u5206\u7C7B \xB7 ",
        searchHits.length,
        " \u6761\u7ED3\u679C",
        searchHits.length > shown.length ? `\uFF08\u663E\u793A\u524D ${shown.length} \u6761\uFF09` : ""
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "pp-codex-results", children: shown.map((hit) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
        "button",
        {
          type: "button",
          className: "pp-codex-result",
          "data-codex-search-hit": `${hit.kind}:${hit.id}`,
          onClick: () => openEntry(hit.kind, hit.id, "search"),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
              CodexImage,
              {
                className: "pp-codex-resulticon",
                src: hit.icon,
                name: hit.name,
                quality: hit.quality,
                alt: ""
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "pp-codex-resultmain", children: [
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-resultname", children: hit.name }),
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-resultmeta", children: hit.meta })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-dot", style: qualityOfSearchHit(hit), "aria-hidden": "true" })
          ]
        },
        `${hit.kind}:${hit.id}`
      )) })
    ] });
  }
  function renderCategory() {
    if (activeCategory === void 0) {
      return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(EmptyState, { kind: "category", title: "\u8FD8\u6CA1\u6709\u56FE\u9274\u6570\u636E", hint: "\u6570\u636E\u5FEB\u7167\u4E3A\u7A7A\u3002" });
    }
    return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
      subcategories.length === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "pp-codex-pills", role: "group", "aria-label": "\u5B50\u7C7B\u7B5B\u9009", children: [ALL_SUBCATEGORIES, ...subcategories].map((name2) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        "button",
        {
          type: "button",
          className: "pp-codex-pill",
          "data-active": name2 === subcategory ? "true" : "false",
          onClick: () => pickSubcategory(name2),
          children: name2
        },
        name2
      )) }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("p", { className: "pp-codex-shown", "data-codex-shown": true, children: [
        "\u5DF2\u663E\u793A ",
        visibleEntries.length,
        " / ",
        tileEntries.length
      ] }),
      tileEntries.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(EmptyState, { kind: "category", title: "\u8FD9\u4E2A\u5206\u7C7B\u8FD8\u6CA1\u6709\u6761\u76EE", hint: "\u6362\u4E00\u4E2A\u5B50\u7C7B\u770B\u770B\u5427\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "pp-codex-items", children: visibleEntries.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
        "button",
        {
          type: "button",
          className: "pp-codex-item",
          "data-codex-item": entry.id,
          onClick: () => openEntry(entry.kind, entry.id, "category"),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
              CodexImage,
              {
                className: "pp-codex-itemicon",
                src: entry.icon,
                name: entry.name,
                quality: entry.quality,
                alt: ""
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-itemname", children: entry.name }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-itemmeta", children: entry.meta })
          ]
        },
        `${entry.kind}:${entry.id}`
      )) }),
      hasMore ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "pp-codex-sentinel", ref: sentinelRef, "aria-hidden": "true" }) : null,
      hasMore ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "pp-codex-end", children: "\u5DF2\u5230\u5E95\u90E8" })
    ] });
  }
  function renderEntry() {
    if (selectedItem !== void 0) return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ItemEntry, { item: selectedItem });
    if (selectedNeighbor !== void 0) return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(NeighborEntry, { neighbor: selectedNeighbor });
    return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(EmptyState, { kind: "entry", title: "\u6CA1\u6709\u627E\u5230\u8FD9\u4E2A\u6761\u76EE", hint: "\u5B83\u53EF\u80FD\u5DF2\u88AB\u79FB\u51FA\u56FE\u9274\uFF0C\u8FD4\u56DE\u91CD\u65B0\u9009\u62E9\u3002" });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
    "div",
    {
      className: "pp-codex",
      "data-codex-view": view,
      "data-codex-search": settledQuery === "" ? void 0 : settledQuery,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("style", { children: CODEX_CSS }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("header", { className: "pp-codex-head", children: view === "index" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-heading", children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h1", { className: "pp-codex-title", children: "\u56FE\u9274" }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-subtitle", children: totalText(catalog) })
          ] }),
          onExit === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "pp-codex-exit", onClick: onExit, children: "\u9000\u51FA" })
        ] }) : view === "category" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "pp-codex-back", onClick: backFromCategory, children: "\u2190 \u56FE\u9274" }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-heading", children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h1", { className: "pp-codex-title", children: activeCategory?.name ?? "\u56FE\u9274" }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-subtitle", children: activeCategory === void 0 ? "" : countText(activeCategory, catalog) })
          ] })
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "pp-codex-back", onClick: backFromEntry, children: "\u2190 \u8FD4\u56DE" }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "pp-codex-heading", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h1", { className: "pp-codex-title", children: "\u56FE\u9274\u6761\u76EE" }) })
        ] }) }),
        view === "entry" ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-search", children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "pp-codex-searchicon", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("svg", { viewBox: "0 0 20 20", width: "14", height: "14", fill: "none", stroke: "currentColor", strokeWidth: "1.8", children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("circle", { cx: "8.5", cy: "8.5", r: "5.5" }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("path", { d: "M13 13l4 4", strokeLinecap: "round" })
          ] }) }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
            "input",
            {
              className: "pp-codex-searchinput",
              type: "search",
              value: query,
              placeholder: "\u641C\u7D22\u5168\u90E8\u56FE\u9274",
              "aria-label": "\u641C\u7D22\u5168\u90E8\u56FE\u9274",
              enterKeyHint: "search",
              onChange: (event) => setQuery(event.target.value)
            }
          ),
          query === "" ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "pp-codex-searchclear", "aria-label": "\u6E05\u7A7A\u641C\u7D22", onClick: clearSearch, children: "\xD7" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "pp-codex-scroll", ref: scrollRef, children: [
          searchActive ? renderSearchResults() : view === "index" ? renderIndex() : view === "category" ? renderCategory() : renderEntry(),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(DataStatus, { catalog })
        ] })
      ]
    }
  );
}
var CODEX_CSS = `
.pp-codex{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;
  color:#3A2E22;background:radial-gradient(130% 80% at 8% -8%,#FFFDF6 0%,#FBF3E2 46%,#F3E4CB 100%);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,system-ui,sans-serif;}
.pp-codex::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.55;
  background-image:radial-gradient(rgba(181,119,49,.12) .8px,transparent 1.1px),radial-gradient(rgba(181,119,49,.08) .8px,transparent 1.2px);
  background-size:17px 17px,29px 29px;background-position:3px 5px,11px 19px;}
.pp-codex *,.pp-codex *::before,.pp-codex *::after{box-sizing:border-box;}
.pp-codex-head{position:relative;z-index:1;display:flex;align-items:center;gap:10px;padding:14px 14px 8px;flex:none;}
.pp-codex-heading{min-width:0;display:flex;flex-direction:column;gap:2px;}
.pp-codex-title{margin:0;font-size:17px;font-weight:800;letter-spacing:.12em;line-height:1.2;color:#3A2E22;}
.pp-codex-subtitle{font-size:10.5px;color:#7A6550;letter-spacing:.04em;}
.pp-codex-exit{margin-left:auto;flex:none;font-size:11px;font-weight:700;color:#7A6550;padding:5px 11px;
  border-radius:99px;border:1px solid rgba(211,188,142,.95);background:rgba(255,253,246,.7);cursor:pointer;}
.pp-codex-exit:hover{color:#3A2E22;border-color:#F5C84B;background:#FFFDF6;}
.pp-codex-back{margin-right:2px;flex:none;font-size:11.5px;font-weight:700;color:#7A6550;padding:5px 10px;
  border-radius:99px;border:1px solid rgba(211,188,142,.85);background:rgba(255,253,246,.72);cursor:pointer;}
.pp-codex-back:hover{color:#3A2E22;border-color:#F5C84B;background:#FFFDF6;}
.pp-codex-search{position:relative;z-index:1;margin:0 14px 10px;flex:none;}
.pp-codex-searchicon{position:absolute;left:11px;top:50%;transform:translateY(-50%);color:#7A6550;display:grid;place-items:center;pointer-events:none;}
.pp-codex-searchinput{width:100%;padding:9px 32px 9px 32px;font-size:12px;color:#3A2E22;
  background:#FFFDF6;border:1px solid rgba(211,188,142,.95);border-radius:14px;outline:none;
  box-shadow:inset 0 1px 2px rgba(58,46,34,.04);transition:border-color .15s ease,box-shadow .15s ease;
  font-family:inherit;-webkit-appearance:none;appearance:none;}
.pp-codex-searchinput::placeholder{color:#A9947C;}
.pp-codex-searchinput:focus{border-color:#F5C84B;box-shadow:0 0 0 3px rgba(245,200,75,.22);}
.pp-codex-searchinput::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none;}
.pp-codex-searchclear{position:absolute;right:7px;top:50%;transform:translateY(-50%);width:22px;height:22px;
  display:grid;place-items:center;border:0;border-radius:50%;background:rgba(58,46,34,.08);color:#7A6550;
  font-size:15px;line-height:1;cursor:pointer;}
.pp-codex-searchclear:hover{background:rgba(245,200,75,.4);color:#3A2E22;}
.pp-codex-scroll{position:relative;z-index:1;flex:1;overflow-y:auto;overflow-x:hidden;padding:2px 14px 20px;}
.pp-codex-scroll::-webkit-scrollbar{width:6px;}
.pp-codex-scroll::-webkit-scrollbar-thumb{background:rgba(181,119,49,.28);border-radius:99px;}
.pp-codex-scroll::-webkit-scrollbar-track{background:transparent;}

.pp-codex-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding-top:2px;}
.pp-codex-card{position:relative;display:flex;flex-direction:column;gap:8px;min-height:104px;
  padding:12px 11px 13px;text-align:left;border-radius:18px;cursor:pointer;overflow:hidden;
  background:linear-gradient(180deg,#FFFDF6 0%,#FBF3E2 100%);
  border:1px solid rgba(211,188,142,.95);
  box-shadow:0 6px 16px rgba(122,101,80,.10),inset 0 1px 0 #fff;
  transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease;}
.pp-codex-card:hover{transform:translateY(-2px);border-color:rgba(245,200,75,.95);
  box-shadow:0 10px 22px rgba(122,101,80,.18),inset 0 1px 0 #fff;}
.pp-codex-card:active{transform:translateY(0) scale(.985);}
.pp-codex-cardtop{display:flex;align-items:center;gap:9px;min-width:0;}
.pp-codex-cardicon{width:42px;height:42px;flex:none;border-radius:13px;object-fit:cover;
  border:1px solid rgba(211,188,142,.95);background:linear-gradient(150deg,#F4E5C9,#EFDDBB);}
.pp-codex-cardmeta{min-width:0;display:flex;flex-direction:column;gap:3px;}
.pp-codex-cardname{font-size:13.5px;font-weight:800;color:#3A2E22;letter-spacing:.05em;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.pp-codex-cardcount{font-size:10.5px;color:#7A6550;font-variant-numeric:tabular-nums;}
.pp-codex-cardprogress{display:block;height:5px;border-radius:99px;background:rgba(58,46,34,.09);overflow:hidden;margin-top:auto;}
.pp-codex-cardbar{display:block;height:100%;border-radius:99px;
  background:linear-gradient(90deg,#D3BC8E,#F5C84B);box-shadow:0 0 6px rgba(245,200,75,.5);}
.pp-codex-badge{position:absolute;top:9px;right:9px;padding:1.5px 7px;border-radius:99px;font-size:9.5px;
  font-weight:800;color:#3A2E22;background:linear-gradient(180deg,#FFE9A8,#F5C84B);
  border:1px solid rgba(181,119,49,.38);font-variant-numeric:tabular-nums;box-shadow:0 2px 5px rgba(122,101,80,.16);}
.pp-codex-footnote{padding:16px 6px 2px;margin:0;font-size:10.5px;line-height:1.6;color:#7A6550;text-align:center;}

.pp-codex-pills{display:flex;flex-wrap:wrap;gap:6px;padding:3px 0 10px;}
.pp-codex-pill{padding:4px 10px;border-radius:99px;font-size:11px;font-weight:600;color:#7A6550;
  background:rgba(255,253,246,.85);border:1px solid rgba(211,188,142,.85);cursor:pointer;
  transition:background .14s ease,color .14s ease,border-color .14s ease;}
.pp-codex-pill:hover{color:#3A2E22;border-color:#F5C84B;}
.pp-codex-pill[data-active="true"]{color:#3A2E22;font-weight:800;border-color:#D3BC8E;
  background:linear-gradient(180deg,#FFE9A8,#F5C84B);box-shadow:0 2px 6px rgba(122,101,80,.16);}
.pp-codex-shown{margin:0 0 9px;font-size:10.5px;color:#7A6550;font-variant-numeric:tabular-nums;letter-spacing:.03em;}
.pp-codex-items{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:8px;}
.pp-codex-item{display:flex;flex-direction:column;gap:5px;min-width:0;padding:7px 6px 8px;border-radius:14px;
  background:rgba(255,253,246,.9);border:1px solid rgba(211,188,142,.82);cursor:pointer;
  transition:transform .14s ease,border-color .14s ease,box-shadow .14s ease;}
.pp-codex-item:hover{transform:translateY(-2px);border-color:#F5C84B;box-shadow:0 6px 14px rgba(122,101,80,.14);}
.pp-codex-item:active{transform:scale(.97);}
.pp-codex-itemicon{width:100%;aspect-ratio:1;border-radius:10px;object-fit:contain;background:linear-gradient(160deg,#F6E9CF,#EFDDB8);}
.pp-codex-itemname{font-size:10.5px;font-weight:700;line-height:1.35;color:#3A2E22;text-align:center;
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;}
.pp-codex-itemmeta{font-size:9px;line-height:1.2;color:#A9947C;text-align:center;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.pp-codex-sentinel{height:18px;}
.pp-codex-end{padding:14px 0 2px;margin:0;font-size:10px;color:#A9947C;text-align:center;letter-spacing:.08em;}

.pp-codex-empty{padding:44px 18px;text-align:center;color:#7A6550;}
.pp-codex-empty-mark{width:42px;height:42px;margin:0 auto 10px;border-radius:50%;display:grid;place-items:center;
  font-size:18px;color:#B57731;background:rgba(245,200,75,.18);border:1px dashed rgba(181,119,49,.5);}
.pp-codex-empty-title{margin:0;font-size:13px;font-weight:800;color:#3A2E22;}
.pp-codex-empty-hint{margin:6px 0 0;font-size:11px;line-height:1.6;color:#7A6550;}
.pp-codex-resultcount{margin:2px 0 8px;font-size:10.5px;color:#7A6550;letter-spacing:.03em;font-variant-numeric:tabular-nums;}
.pp-codex-results{display:flex;flex-direction:column;gap:7px;}
.pp-codex-result{display:flex;align-items:center;gap:10px;width:100%;padding:7px 10px 7px 7px;border-radius:14px;
  text-align:left;background:rgba(255,253,246,.92);border:1px solid rgba(211,188,142,.82);cursor:pointer;
  transition:border-color .14s ease,box-shadow .14s ease,transform .14s ease;}
.pp-codex-result:hover{border-color:#F5C84B;box-shadow:0 5px 14px rgba(122,101,80,.13);transform:translateY(-1px);}
.pp-codex-result:active{transform:scale(.99);}
.pp-codex-resulticon{width:38px;height:38px;flex:none;border-radius:10px;object-fit:cover;
  background:linear-gradient(160deg,#F6E9CF,#EFDDB8);border:1px solid rgba(211,188,142,.7);}
.pp-codex-resultmain{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px;}
.pp-codex-resultname{font-size:12px;font-weight:700;color:#3A2E22;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.pp-codex-resultmeta{font-size:9.5px;color:#7A6550;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.pp-codex-dot{width:9px;height:9px;flex:none;border-radius:50%;border:1px solid rgba(58,46,34,.14);}

.pp-codex-entry{display:flex;flex-direction:column;gap:12px;padding-top:2px;}
.pp-codex-herocard{position:relative;display:flex;flex-direction:column;align-items:center;gap:10px;
  padding:18px 14px 16px;border-radius:22px;overflow:hidden;
  background:linear-gradient(180deg,#FFFDF6 0%,#FBF3E2 100%);border:1px solid rgba(211,188,142,.95);
  box-shadow:0 8px 20px rgba(122,101,80,.12),inset 0 1px 0 #fff;}
.pp-codex-herocard::after{content:"";position:absolute;right:-36px;top:-46px;width:130px;height:130px;border-radius:50%;
  background:radial-gradient(circle,rgba(245,200,75,.32),transparent 68%);pointer-events:none;}
.pp-codex-herocard-neighbor{background:linear-gradient(180deg,#FFFDF6 0%,#F7EFE0 55%,#FBF3E2 100%);}
.pp-codex-heroimg{position:relative;z-index:1;width:min(164px,58%);aspect-ratio:1;border-radius:20px;object-fit:contain;
  background:radial-gradient(circle at 50% 42%,#FFFDF6 0%,#F5E8CE 100%);
  border:1px solid rgba(211,188,142,.8);box-shadow:0 10px 22px rgba(122,101,80,.16);}
.pp-codex-herocard-neighbor .pp-codex-heroimg{object-fit:cover;border-radius:50%;width:min(138px,48%);}
.pp-codex-entryname{position:relative;z-index:1;margin:0;font-size:19px;font-weight:800;line-height:1.3;
  color:#3A2E22;text-align:center;letter-spacing:.03em;word-break:break-word;}
.pp-codex-badges{position:relative;z-index:1;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;}
.pp-codex-qbadge{display:inline-flex;align-items:center;padding:2px 10px;border-radius:99px;font-size:10.5px;
  font-weight:800;letter-spacing:.04em;color:#FFFDF6;border:1px solid transparent;
  text-shadow:0 1px 1px rgba(58,46,34,.28);box-shadow:0 2px 6px rgba(58,46,34,.16);}
.pp-codex-qbadge-neighbor{background:linear-gradient(135deg,#8FD3E8,#556AD0);}
.pp-codex-tag{display:inline-flex;align-items:center;padding:2px 9px;border-radius:99px;font-size:10.5px;font-weight:600;
  color:#7A6550;background:rgba(245,200,75,.14);border:1px solid rgba(181,119,49,.28);}
.pp-codex-desc{margin:0;padding:0 3px;font-size:12px;line-height:1.8;color:#3A2E22;white-space:pre-wrap;word-break:break-word;}
.pp-codex-intro-title{margin:0 0 5px;padding-left:10px;font-size:12px;font-weight:800;line-height:1.55;color:#3A2E22;
  border-left:3px solid #F5C84B;}
.pp-codex-sec{display:flex;align-items:center;gap:7px;margin:4px 2px -2px;font-size:11.5px;font-weight:800;
  letter-spacing:.08em;color:#3A2E22;}
.pp-codex-sec::before{content:"";width:6px;height:6px;flex:none;transform:rotate(45deg);border-radius:1px;
  background:linear-gradient(140deg,#F5C84B,#B57731);box-shadow:0 0 0 2px rgba(245,200,75,.16);}
.pp-codex-sec::after{content:"";flex:1;height:1px;margin-left:3px;
  background:linear-gradient(90deg,rgba(181,119,49,.3),rgba(181,119,49,0));}
.pp-codex-facts{display:flex;flex-direction:column;margin:0;padding:2px 13px;border-radius:16px;
  background:rgba(255,253,246,.75);border:1px solid rgba(211,188,142,.72);}
.pp-codex-fact{display:grid;grid-template-columns:68px minmax(0,1fr);gap:10px;padding:8px 0;font-size:11.5px;
  border-bottom:1px dashed rgba(211,188,142,.7);}
.pp-codex-fact:last-child{border-bottom:0;}
.pp-codex-fact dt{color:#7A6550;letter-spacing:.02em;}
.pp-codex-fact dd{margin:0;color:#3A2E22;word-break:break-word;}
.pp-codex-dist{display:flex;flex-direction:column;gap:8px;padding:10px 13px 11px;border-radius:16px;
  background:linear-gradient(160deg,rgba(143,211,232,.14),rgba(255,253,246,.78) 62%);
  border:1px solid rgba(211,188,142,.72);}
.pp-codex-dist-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.pp-codex-dist-head .pp-codex-sec{margin:0;}
.pp-codex-dist .pp-codex-sec::after{display:none;}
.pp-codex-dist-regions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;}
.pp-codex-dist-region{padding:1.5px 7px;border-radius:99px;font-size:9.5px;font-weight:700;color:#8A6A2F;
  background:rgba(245,200,75,.2);border:1px solid rgba(181,119,49,.3);}
.pp-codex-dist-gate{display:flex;align-items:baseline;gap:7px;margin:0;padding:6px 9px;border-radius:11px;
  background:linear-gradient(100deg,rgba(245,200,75,.24),rgba(255,253,246,.7));
  border:1px solid rgba(181,119,49,.42);}
.pp-codex-dist-gate b{flex:none;font-size:10.5px;font-weight:800;color:#8A5A18;letter-spacing:.01em;}
.pp-codex-dist-gate span{font-size:9.5px;line-height:1.5;color:#7A6550;}
.pp-codex-dist-season{background:linear-gradient(100deg,rgba(143,211,232,.3),rgba(255,253,246,.7));
  border-color:rgba(85,106,208,.3);}
.pp-codex-dist-season b{color:#3F5A93;}
.pp-codex-dist-appear{display:flex;flex-wrap:wrap;align-items:center;gap:5px;}
.pp-codex-dist-appear-label{font-size:9.5px;font-weight:800;color:#B57731;letter-spacing:.02em;}
.pp-codex-dist-appear-chip{padding:2px 7px;border-radius:8px;font-size:10px;font-weight:600;color:#4A5F6B;
  background:rgba(143,211,232,.18);border:1px solid rgba(143,211,232,.6);}
.pp-codex-dist-legend{margin:0;font-size:9.5px;line-height:1.55;color:#A9947C;}
.pp-codex-dist-islands{display:flex;flex-wrap:wrap;gap:5px;margin:0;padding:0;list-style:none;}
.pp-codex-dist-island{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:9px;
  font-size:10.5px;font-weight:600;color:#3A2E22;background:rgba(255,253,246,.94);
  border:1px solid rgba(211,188,142,.8);}
.pp-codex-dist-island i{width:5px;height:5px;flex:none;border-radius:50%;background:var(--pp-zone,#D3BC8E);
  box-shadow:0 0 0 2px rgba(211,188,142,.2);}
.pp-codex-dist-note{margin:0;font-size:10px;line-height:1.55;color:#7A6550;}
.pp-codex-dist-source{margin:0;font-size:9px;letter-spacing:.02em;color:#A9947C;}
.pp-codex-recipe{display:flex;flex-direction:column;gap:8px;padding:10px 13px 11px;border-radius:16px;
  background:linear-gradient(160deg,rgba(245,200,75,.14),rgba(255,253,246,.82) 60%);
  border:1px solid rgba(211,188,142,.72);}
.pp-codex-recipe-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.pp-codex-recipe-head .pp-codex-sec{margin:0;}
.pp-codex-recipe .pp-codex-sec::after{display:none;}
.pp-codex-recipe-count{font-size:9.5px;font-weight:700;color:#7A6550;white-space:nowrap;}
.pp-codex-recipe-slots{display:flex;flex-wrap:wrap;gap:5px;margin:0;padding:0;list-style:none;}
.pp-codex-recipe-slot{padding:3px 9px;border-radius:9px;font-size:10.5px;font-weight:700;color:#3A2E22;
  background:rgba(255,253,246,.94);border:1.5px solid var(--pp-slot-color,rgba(211,188,142,.85));white-space:nowrap;}
.pp-codex-recipe-source{margin:0;font-size:9px;letter-spacing:.02em;color:#A9947C;}
.pp-codex-growth{display:flex;flex-direction:column;gap:8px;padding:10px 13px 11px;border-radius:16px;
  background:linear-gradient(160deg,rgba(245,200,75,.16),rgba(255,253,246,.82) 60%);
  border:1px solid rgba(211,188,142,.72);}
.pp-codex-grow-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.pp-codex-grow-head .pp-codex-sec{margin:0;}
.pp-codex-growth .pp-codex-sec::after{display:none;}
.pp-codex-grow-badges{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;}
.pp-codex-grow-badge{padding:1.5px 7px;border-radius:99px;font-size:9.5px;font-weight:700;color:#8A6A2F;
  background:rgba(245,200,75,.22);border:1px solid rgba(181,119,49,.3);white-space:nowrap;}
.pp-codex-grow-days{color:#7A6550;background:rgba(255,253,246,.9);border-color:rgba(211,188,142,.8);}
.pp-codex-grow-steps{display:flex;flex-wrap:wrap;align-items:center;gap:3px;margin:0;padding:0;list-style:none;}
.pp-codex-grow-step{display:inline-flex;align-items:center;gap:3px;}
.pp-codex-grow-pill{padding:3px 7px;border-radius:9px;font-size:10.5px;font-weight:700;color:#3A2E22;
  background:rgba(255,253,246,.94);border:1px solid rgba(211,188,142,.85);white-space:nowrap;}
.pp-codex-grow-pill-final{color:#FFFDF6;background:linear-gradient(150deg,#E0B058,#B57731);
  border-color:rgba(181,119,49,.9);}
.pp-codex-grow-harvest{font-size:9px;font-weight:700;color:#B57731;letter-spacing:.02em;}
.pp-codex-grow-step-final{gap:4px;}
.pp-codex-grow-arrow{font-style:normal;font-size:9px;color:#C0A57C;line-height:1;}
.pp-codex-grow-note{margin:0;font-size:10px;line-height:1.55;color:#7A6550;}
.pp-codex-grow-hint{margin:0;font-size:9px;line-height:1.5;color:#A9947C;}
.pp-codex-gifts{display:flex;flex-direction:column;margin:0;padding:3px 13px;border-radius:16px;
  background:rgba(245,200,75,.1);border:1px solid rgba(211,188,142,.72);}
.pp-codex-gift{display:grid;grid-template-columns:46px minmax(0,1fr);gap:10px;padding:7px 0;font-size:11.5px;
  border-bottom:1px dashed rgba(211,188,142,.62);}
.pp-codex-gift:last-child{border-bottom:0;}
.pp-codex-gift dt{font-weight:800;color:#B57731;}
.pp-codex-gift dd{margin:0;color:#3A2E22;line-height:1.6;word-break:break-word;}
.pp-codex-likes{display:flex;flex-direction:column;gap:7px;}
.pp-codex-like{display:flex;gap:9px;padding:7px 9px 7px 7px;border-radius:14px;
  background:rgba(255,253,246,.82);border:1px solid rgba(211,188,142,.7);}
.pp-codex-likeicon{width:40px;height:40px;flex:none;border-radius:10px;object-fit:contain;
  background:linear-gradient(160deg,#F6E9CF,#EFDDB8);border:1px solid rgba(211,188,142,.6);}
.pp-codex-likemain{min-width:0;flex:1;}
.pp-codex-likename{font-size:11.5px;font-weight:800;color:#3A2E22;line-height:1.4;}
.pp-codex-likedetail{margin:2px 0 0;font-size:10px;line-height:1.55;color:#7A6550;white-space:pre-wrap;word-break:break-word;}
.pp-codex-note{margin:0 3px;font-size:11px;line-height:1.6;color:#7A6550;}
.pp-codex-prices{display:flex;flex-direction:column;margin:0;padding:2px 13px;border-radius:16px;
  background:linear-gradient(150deg,rgba(245,200,75,.16),rgba(255,253,246,.8));
  border:1px solid rgba(211,188,142,.72);}
.pp-codex-price{display:grid;grid-template-columns:68px minmax(0,1fr);gap:10px;padding:8px 0;font-size:11.5px;
  border-bottom:1px dashed rgba(211,188,142,.7);}
.pp-codex-price:last-child{border-bottom:0;}
.pp-codex-price dt{color:#7A6550;letter-spacing:.02em;}
.pp-codex-price dd{margin:0;color:#3A2E22;font-weight:800;word-break:break-word;}
.pp-codex-datastatus{margin:12px 3px 2px;padding:8px 11px;border-radius:12px;font-size:9.5px;line-height:1.65;
  color:#7A6550;background:rgba(255,253,246,.55);border:1px dashed rgba(211,188,142,.7);word-break:break-word;}

.pp-codex-img{display:block;}
.pp-codex-imgfb{display:grid;place-items:center;color:#FFFDF6;font-size:16px;font-weight:800;
  text-shadow:0 1px 2px rgba(58,46,34,.28);overflow:hidden;}
.pp-codex-imgfb span{line-height:1;}
.pp-codex button:focus-visible,.pp-codex input:focus-visible{outline:2px solid rgba(245,200,75,.9);outline-offset:2px;}
@media (max-width:300px){.pp-codex-grid{gap:8px;}.pp-codex-card{padding:10px 9px 12px;min-height:96px;}}
`;

// src/client/views/GuideFlow.tsx
var import_react10 = require("react");

// src/client/views/FishingGuide.tsx
var import_react4 = require("react");

// src/client/views/fishing-styles.tsx
var import_jsx_runtime6 = require("react/jsx-runtime");
function FishingStyles() {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("style", { children: FISHING_CSS });
}
var FISHING_CSS = `
.pp-fishing-root{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;
  color:${C.ink};background:radial-gradient(130% 80% at 8% -8%,${C.paper} 0%,${C.cream} 46%,#F3E4CB 100%);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,system-ui,sans-serif;}
.pp-fishing-root *,.pp-fishing-root *::before,.pp-fishing-root *::after{box-sizing:border-box;}
.pp-fishing-root::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.55;
  background-image:radial-gradient(rgba(181,119,49,.12) .8px,transparent 1.1px),radial-gradient(rgba(181,119,49,.08) .8px,transparent 1.2px);
  background-size:17px 17px,29px 29px;background-position:3px 5px,11px 19px;}

.pp-fishing-head{position:relative;z-index:2;flex:none;display:flex;align-items:center;gap:9px;
  padding:14px 14px 11px;overflow:hidden;color:${C.cream};
  background:linear-gradient(135deg,#1B2B4A 0%,#12233C 100%);}
.pp-fishing-head::after{content:"";position:absolute;right:-42px;top:-64px;width:150px;height:150px;border-radius:50%;
  background:radial-gradient(circle,rgba(245,200,75,.26),transparent 66%);pointer-events:none;}
.pp-fishing-back{position:relative;z-index:1;flex:none;width:30px;height:30px;display:grid;place-items:center;
  border-radius:10px;border:1px solid rgba(211,188,142,.42);background:rgba(251,243,226,.07);color:${C.cream};
  font-family:inherit;font-size:15px;line-height:1;cursor:pointer;
  transition:color .14s ease,border-color .14s ease,background .14s ease;}
.pp-fishing-back:hover{background:rgba(245,200,75,.16);border-color:rgba(245,200,75,.6);}
.pp-fishing-heading{position:relative;z-index:1;min-width:0;display:flex;flex-direction:column;gap:2px;}
.pp-fishing-title{margin:0;font-size:17px;font-weight:800;letter-spacing:.1em;line-height:1.2;color:${C.cream};}
.pp-fishing-sub{font-size:10px;color:rgba(251,243,226,.62);letter-spacing:.04em;line-height:1.45;}

.pp-fishing-anchors{position:relative;z-index:2;flex:none;display:flex;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;
  padding:8px 14px;background:rgba(251,243,226,.96);border-bottom:1px solid rgba(211,188,142,.8);
  scrollbar-width:none;-webkit-overflow-scrolling:touch;}
.pp-fishing-anchors::-webkit-scrollbar{display:none;}
.pp-fishing-anchor{flex:none;padding:4px 12px;border-radius:99px;cursor:pointer;font-family:inherit;font-size:11px;
  font-weight:600;color:${C.inkSoft};background:rgba(255,253,246,.85);border:1px solid rgba(211,188,142,.85);
  transition:background .14s ease,color .14s ease,border-color .14s ease,box-shadow .14s ease;}
.pp-fishing-anchor:hover{color:${C.ink};border-color:${C.gold};}
.pp-fishing-anchor[data-active="true"]{color:${C.ink};font-weight:800;border-color:${C.goldDeep};
  background:linear-gradient(180deg,#FFE9A8,${C.gold});box-shadow:0 2px 6px rgba(122,101,80,.16);}

.pp-fishing-scroll{position:relative;z-index:1;flex:1;overflow-y:auto;overflow-x:hidden;padding:12px 14px 22px;
  scroll-behavior:smooth;}
.pp-fishing-scroll::-webkit-scrollbar{width:6px;}
.pp-fishing-scroll::-webkit-scrollbar-thumb{background:rgba(181,119,49,.28);border-radius:99px;}
.pp-fishing-scroll::-webkit-scrollbar-track{background:transparent;}
.pp-fishing-scroll-center{display:flex;flex-direction:column;justify-content:center;}

.pp-fishing-section{padding:2px 0 6px;scroll-margin-top:2px;}
.pp-fishing-section + .pp-fishing-section{margin-top:16px;padding-top:14px;border-top:1px dashed rgba(181,119,49,.28);}
.pp-fishing-section-head{display:flex;align-items:baseline;gap:8px;margin:0 2px 10px;min-width:0;}
.pp-fishing-kicker{flex:none;font-size:9.5px;font-weight:800;letter-spacing:.14em;color:${C.brown};
  font-variant-numeric:tabular-nums;}
.pp-fishing-section-title{margin:0;font-size:15px;font-weight:800;letter-spacing:.06em;color:${C.ink};}
.pp-fishing-section-note{margin-left:auto;min-width:0;font-size:9.5px;color:${C.inkSoft};text-align:right;
  line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}

.pp-fishing-card{position:relative;padding:12px;border-radius:16px;
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 6px 16px rgba(122,101,80,.08),inset 0 1px 0 #fff;}
.pp-fishing-card + .pp-fishing-card{margin-top:10px;}
.pp-fishing-card-title{display:flex;align-items:center;gap:6px;margin:0 0 8px;font-size:11.5px;font-weight:800;
  letter-spacing:.06em;color:${C.ink};}
.pp-fishing-card-title::before{content:"";width:6px;height:6px;flex:none;transform:rotate(45deg);border-radius:1px;
  background:linear-gradient(140deg,${C.gold},${C.brown});box-shadow:0 0 0 2px rgba(245,200,75,.16);}
.pp-fishing-card-title span{margin-left:auto;font-size:9.5px;font-weight:600;color:${C.inkSoft};letter-spacing:.02em;}
.pp-fishing-card-gold{background:linear-gradient(180deg,#FFF9E6 0%,${C.cream} 100%);border-color:rgba(245,200,75,.75);}

.pp-fishing-unlock{list-style:none;margin:0;padding:0;}
.pp-fishing-unlock li{position:relative;display:flex;gap:9px;align-items:flex-start;padding:5px 0;
  font-size:11.5px;line-height:1.55;color:${C.ink};}
.pp-fishing-unlock li + li{padding-top:8px;}
.pp-fishing-unlock li + li::before{content:"";position:absolute;left:8.5px;top:-2px;height:8px;
  border-left:1px dashed rgba(181,119,49,.5);}
.pp-fishing-unlock-num{flex:none;width:18px;height:18px;display:grid;place-items:center;border-radius:50%;
  font-size:9px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.4);}
.pp-fishing-unlock-text{min-width:0;word-break:break-word;}

.pp-fishing-negatives{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px;padding-top:9px;
  border-top:1px dashed rgba(211,188,142,.85);}
.pp-fishing-negatives-lead{font-size:9.5px;color:${C.inkSoft};letter-spacing:.02em;}
.pp-fishing-negative{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:99px;
  font-size:10.5px;font-weight:700;color:#9C3524;background:rgba(225,98,74,.10);
  border:1px solid rgba(225,98,74,.32);}
.pp-fishing-negative b{font-size:9px;font-weight:900;line-height:1;}

.pp-fishing-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:7px;}
.pp-fishing-step{display:flex;align-items:flex-start;gap:9px;padding:8px 9px;border-radius:12px;
  background:rgba(27,43,74,.035);border:1px dashed rgba(181,119,49,.28);}
.pp-fishing-step-num{flex:none;width:20px;height:20px;display:grid;place-items:center;border-radius:7px;
  font-size:10px;font-weight:800;color:#FFFDF6;font-variant-numeric:tabular-nums;
  background:linear-gradient(150deg,${C.brown},#8A5A18);box-shadow:inset 0 1px 0 rgba(255,255,255,.25);}
.pp-fishing-step-text{min-width:0;font-size:11.5px;line-height:1.6;color:${C.ink};word-break:break-word;}

.pp-fishing-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px;}
.pp-fishing-list li{position:relative;padding-left:12px;font-size:11px;line-height:1.65;color:${C.inkSoft};
  word-break:break-word;}
.pp-fishing-list li::before{content:"";position:absolute;left:2px;top:7px;width:4px;height:4px;border-radius:50%;
  background:${C.brown};opacity:.6;}

.pp-fishing-rows{display:flex;flex-direction:column;}
.pp-fishing-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:2px 10px;align-items:baseline;
  padding:6px 0;}
.pp-fishing-row + .pp-fishing-row{border-top:1px dashed rgba(211,188,142,.7);}
.pp-fishing-row-main{min-width:0;font-size:11.5px;font-weight:600;color:${C.ink};word-break:break-word;}
.pp-fishing-row-meta{font-size:10px;color:${C.inkSoft};text-align:right;line-height:1.5;
  font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}

.pp-fishing-tip{margin:0;padding:7px 9px;border-radius:11px;font-size:10.5px;line-height:1.65;color:${C.ink};
  background:rgba(143,211,232,.12);border:1px solid rgba(143,211,232,.45);}
.pp-fishing-tip + .pp-fishing-tip{margin-top:6px;}
.pp-fishing-tip b{font-weight:800;color:#2C5C74;}

.pp-fishing-measured{display:inline-flex;align-items:center;margin-left:5px;padding:0 5px;border-radius:99px;
  font-size:8.5px;font-weight:800;line-height:1.65;letter-spacing:.04em;color:#8A5A18;white-space:nowrap;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.45);
  vertical-align:1px;}

.pp-fishing-waters{display:flex;flex-direction:column;gap:10px;}
.pp-fishing-water{padding:12px;border-radius:16px;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 6px 16px rgba(122,101,80,.08),inset 0 1px 0 #fff;}
.pp-fishing-water-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;}
.pp-fishing-water-name{margin:0;font-size:13px;font-weight:800;letter-spacing:.05em;color:${C.ink};}
.pp-fishing-access{flex:none;padding:1px 7px;border-radius:99px;font-size:9.5px;font-weight:700;color:${C.brown};
  background:rgba(245,200,75,.18);border:1px solid rgba(181,119,49,.35);}
.pp-fishing-water-how{margin:0 0 8px;font-size:10.5px;line-height:1.65;color:${C.inkSoft};word-break:break-word;}
.pp-fishing-fishes{list-style:none;margin:0 0 8px;padding:0;display:flex;flex-direction:column;gap:4px;}
.pp-fishing-fish{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:8px;align-items:baseline;
  padding:3px 8px;border-radius:8px;background:rgba(143,211,232,.10);border:1px solid rgba(143,211,232,.28);}
.pp-fishing-fish-name{min-width:0;font-size:11px;font-weight:600;color:${C.ink};overflow-wrap:anywhere;}
.pp-fishing-fish-meta{font-size:9.5px;line-height:1.45;color:#2C5C74;text-align:right;white-space:nowrap;
  font-variant-numeric:tabular-nums;}
.pp-fishing-water-tips{margin-top:2px;}

.pp-fishing-note{margin:9px 2px 0;font-size:9.5px;line-height:1.65;color:${C.inkSoft};word-break:break-word;}
.pp-fishing-note b{color:${C.brown};font-weight:700;}

.pp-fishing-params{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:10px;}
.pp-fishing-param{padding:9px 10px;border-radius:13px;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 3px 10px rgba(122,101,80,.06);}
.pp-fishing-param-label{display:block;font-size:9.5px;line-height:1.45;color:${C.inkSoft};}
.pp-fishing-param-value{display:flex;align-items:baseline;flex-wrap:wrap;margin-top:3px;font-size:17px;
  font-weight:800;line-height:1.15;color:${C.ink};font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}
.pp-fishing-param-value small{margin-left:2px;font-size:10px;font-weight:600;color:${C.inkSoft};}

.pp-fishing-diagram{margin:0;padding:11px;border-radius:16px;
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 6px 16px rgba(122,101,80,.08),inset 0 1px 0 #fff;}
.pp-fishing-diagram + .pp-fishing-diagram{margin-top:10px;}
.pp-fishing-diagram-head{display:flex;align-items:baseline;gap:8px;margin-bottom:9px;min-width:0;}
.pp-fishing-diagram-title{min-width:0;font-size:11.5px;font-weight:800;color:${C.ink};letter-spacing:.02em;}
.pp-fishing-diagram-size{flex:none;margin-left:auto;font-size:10px;font-weight:700;color:${C.brown};
  font-variant-numeric:tabular-nums;white-space:nowrap;}
.pp-fishing-pond-stage{padding:12px 10px 8px;border-radius:12px;border:1px dashed rgba(181,119,49,.32);
  background:radial-gradient(circle at 50% 18%,#F8F2E3 0%,#EFE3CB 100%);}
.pp-fishing-pond-row{display:flex;align-items:flex-end;justify-content:center;gap:8px;}
.pp-fishing-pond-wrap{flex:1 1 0;min-width:0;}
.pp-fishing-pond{position:relative;display:flex;align-items:center;justify-content:center;width:100%;
  border-radius:10px;border:2px solid rgba(85,106,208,.30);
  background:linear-gradient(160deg,#EDF9FC 0%,#CBE7F0 58%,#AFD7E5 100%);
  box-shadow:0 4px 10px rgba(122,101,80,.12),inset 0 0 0 1px rgba(255,255,255,.7);}
.pp-fishing-pond-edge{position:absolute;inset:5px;border-radius:6px;
  border:1px solid rgba(85,106,208,.32);
  background:linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,0) 55%);}
.pp-fishing-pond-label{position:relative;z-index:1;font-size:10px;font-weight:800;color:#2C5C74;
  font-variant-numeric:tabular-nums;letter-spacing:.02em;text-shadow:0 1px 0 rgba(255,255,255,.65);}
.pp-fishing-gap{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
  align-self:center;flex:none;max-width:58px;font-size:9px;line-height:1.3;color:${C.inkSoft};
  text-align:center;font-variant-numeric:tabular-nums;}
.pp-fishing-gap-arrow{flex:none;font-size:13px;line-height:1;color:${C.brown};}
.pp-fishing-gap-text{overflow-wrap:anywhere;}
.pp-fishing-gap-below{flex-direction:row;max-width:none;width:100%;margin-top:9px;padding-top:6px;
  border-top:1px dashed rgba(181,119,49,.55);font-size:9.5px;line-height:1.5;}
.pp-fishing-diagram-caption{margin:9px 0 0;font-size:10px;line-height:1.6;color:${C.inkSoft};
  word-break:break-word;}

.pp-fishing-rank-head{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:0 2px 6px;
  border-bottom:1px solid rgba(181,119,49,.25);font-size:9.5px;font-weight:800;letter-spacing:.08em;
  color:${C.brown};}
.pp-fishing-rank-head span:last-child{text-align:right;}
.pp-fishing-rank{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:baseline;
  padding:7px 2px;}
.pp-fishing-rank + .pp-fishing-rank{border-top:1px dashed rgba(211,188,142,.7);}
.pp-fishing-rank-main{min-width:0;display:flex;flex-direction:column;gap:1px;}
.pp-fishing-rank-name{font-size:11.5px;font-weight:700;color:${C.ink};overflow-wrap:anywhere;}
.pp-fishing-rank-no{display:inline-block;min-width:15px;margin-right:4px;font-size:9px;font-weight:800;
  color:${C.brown};font-variant-numeric:tabular-nums;}
.pp-fishing-rank-meta{font-size:9.5px;line-height:1.45;color:${C.inkSoft};overflow-wrap:anywhere;}
.pp-fishing-rank-price{font-size:14px;font-weight:800;line-height:1.2;color:${C.ink};text-align:right;
  white-space:nowrap;font-variant-numeric:tabular-nums;}
.pp-fishing-rank-price small{margin-left:1px;font-size:9px;font-weight:600;color:${C.inkSoft};}
.pp-fishing-rank[data-top="true"] .pp-fishing-rank-price{color:#8A5A18;}

.pp-fishing-weathers{display:flex;flex-wrap:wrap;gap:6px;}
.pp-fishing-weather{display:flex;flex-direction:column;gap:1px;max-width:100%;padding:5px 8px;border-radius:10px;
  background:rgba(143,211,232,.12);border:1px solid rgba(143,211,232,.45);}
.pp-fishing-weather-name{font-size:10.5px;font-weight:700;color:${C.ink};overflow-wrap:anywhere;}
.pp-fishing-weather-meta{font-size:9px;line-height:1.4;color:#2C5C74;overflow-wrap:anywhere;}

.pp-fishing-text{margin:0 0 8px;font-size:11px;line-height:1.65;color:${C.inkSoft};word-break:break-word;}
.pp-fishing-subtitle{margin:9px 0 5px;font-size:10.5px;font-weight:800;letter-spacing:.04em;color:${C.brown};}

.pp-fishing-sources{display:flex;flex-direction:column;gap:6px;}
.pp-fishing-source{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border-radius:9px;text-decoration:none;
  background:rgba(245,200,75,.10);border:1px solid rgba(211,188,142,.7);
  transition:background .14s ease,border-color .14s ease;}
.pp-fishing-source:hover{background:rgba(245,200,75,.18);border-color:${C.gold};}
.pp-fishing-source-name{font-size:10.5px;font-weight:700;color:${C.ink};}
.pp-fishing-source-note{font-size:9px;line-height:1.45;color:${C.inkSoft};overflow-wrap:anywhere;}
.pp-fishing-foot{margin-top:16px;padding-top:12px;border-top:1px dashed rgba(181,119,49,.35);}
.pp-fishing-foot-note{margin:10px 0 0;text-align:center;font-size:9.5px;letter-spacing:.04em;color:${C.inkSoft};}

.pp-fishing-empty{padding:44px 16px;text-align:center;color:${C.inkSoft};}
.pp-fishing-empty-mark{width:42px;height:42px;margin:0 auto 10px;border-radius:50%;display:grid;place-items:center;
  font-size:18px;color:${C.brown};background:rgba(245,200,75,.18);border:1px dashed rgba(181,119,49,.5);}
.pp-fishing-empty-title{margin:0;font-size:13px;font-weight:800;color:${C.ink};}
.pp-fishing-empty-hint{margin:6px 0 0;font-size:11px;line-height:1.65;color:${C.inkSoft};}
.pp-fishing-empty-action{margin-top:12px;padding:7px 16px;border-radius:99px;cursor:pointer;font-family:inherit;
  font-size:11px;font-weight:800;color:${C.ink};background:linear-gradient(180deg,#FFE9A8,${C.gold});
  border:1px solid rgba(181,119,49,.45);}

.pp-fishing-root button:focus-visible{outline:2px solid rgba(245,200,75,.9);outline-offset:2px;}
@media (max-width:340px){
  .pp-fishing-card{padding:10px;}
  .pp-fishing-water{padding:10px;}
  .pp-fishing-diagram{padding:10px;}
  .pp-fishing-param-value{font-size:15px;}
  .pp-fishing-param{padding:8px;}
  .pp-fishing-pond-row{gap:10px;}
  .pp-fishing-gap{max-width:52px;font-size:8.5px;}
  .pp-fishing-pond-label{font-size:9px;}
  .pp-fishing-rank-price{font-size:13px;}
  .pp-fishing-section-note{display:none;}
}

@media (prefers-reduced-motion: reduce){
  .pp-fishing-scroll{scroll-behavior:auto;}
  .pp-fishing-anchor,.pp-fishing-back,.pp-fishing-empty-action,.pp-fishing-source{transition:none;}
}
`;

// src/client/views/FishingGuide.tsx
var import_jsx_runtime7 = require("react/jsx-runtime");
var SECTIONS = [
  { id: "start", label: "\u4E0A\u624B" },
  { id: "spots", label: "\u9C7C\u70B9" },
  { id: "pond", label: "\u6E14\u573A" },
  { id: "value", label: "\u6536\u76CA" }
];
var INITIAL_SCROLL_SPY = { active: "start", jumping: null };
function reduceScrollSpy(state2, action) {
  if (action.type === "activate") return { active: action.id, jumping: action.id };
  if (action.type === "settle") {
    return state2.jumping === null ? state2 : { active: state2.jumping, jumping: null };
  }
  if (state2.jumping !== null) return state2;
  return state2.active === action.id ? state2 : { active: action.id, jumping: null };
}
function findSection(root, id) {
  if (root === null || root === void 0) return null;
  return root.querySelector(`[data-fishing-section="${id}"]`);
}
function shouldReduceMotion() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches === true;
  } catch {
    return false;
  }
}
function preferredScrollBehavior() {
  return shouldReduceMotion() ? "auto" : "smooth";
}
function asList(value) {
  return Array.isArray(value) ? value : [];
}
function metaText(parts) {
  return parts.filter((part) => typeof part === "string" && part.trim() !== "").join(" \xB7 ");
}
function MeasuredBadge() {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-measured", "data-fishing-measured": "true", children: "\u5B9E\u6D4B" });
}
function TipLine({ tip }) {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("p", { className: "pp-fishing-tip", children: [
    tip.text,
    tip.measured === true ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(MeasuredBadge, {}) : null
  ] });
}
function FishingBackButton({ onBack }) {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
    "button",
    {
      type: "button",
      className: "pp-fishing-back",
      "data-fishing-back": "true",
      "aria-label": "\u8FD4\u56DE\u653B\u7565",
      onClick: onBack,
      children: "\u2190"
    }
  );
}
function FishingHead(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-head", children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(FishingBackButton, { onBack: props.onBack }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-heading", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h2", { className: "pp-fishing-title", children: "\u9493\u9C7C\u5927\u5E08" }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-sub", children: "\u89E3\u9501 \xB7 \u9C7C\u70B9 \xB7 \u6E14\u573A \xB7 \u6536\u76CA\uFF0C\u4E00\u9875\u770B\u5B8C" })
    ] })
  ] });
}
function SectionShell(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
    "section",
    {
      className: "pp-fishing-section",
      id: `pp-fishing-${props.id}`,
      "data-fishing-section": props.id,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-section-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-kicker", children: props.index }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h3", { className: "pp-fishing-section-title", children: props.title }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-section-note", children: props.note })
        ] }),
        props.children
      ]
    }
  );
}
function EmptySectionNote(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "pp-fishing-note", children: props.children });
}
function StartSection({ start }) {
  const unlock = asList(start?.unlock);
  const steps = asList(start?.steps);
  const negatives = asList(start?.negatives);
  const pitfalls = asList(start?.pitfalls);
  const tips = asList(start?.tips);
  const dishes = asList(start?.dishes);
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SectionShell, { id: "start", index: "01", title: "\u4E0A\u624B", note: "\u89E3\u9501 \xB7 \u64CD\u4F5C \xB7 \u5E38\u89C1\u5751", children: start === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(EmptySectionNote, { children: "\u4E0A\u624B\u8D44\u6599\u8FD8\u6CA1\u6574\u7406\u597D\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(import_jsx_runtime7.Fragment, { children: [
    unlock.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h4", { className: "pp-fishing-card-title", children: "\u89E3\u9501\u94FE\u8DEF" }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("ol", { className: "pp-fishing-unlock", children: unlock.map((step, index) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("li", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-unlock-num", children: index + 1 }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-unlock-text", children: step })
      ] }, `${index}:${step}`)) }),
      negatives.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-negatives", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-negatives-lead", children: "\u5148\u6392\u9664\u8FD9\u4E24\u6837" }),
        negatives.map((negative) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: "pp-fishing-negative", children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("b", { "aria-hidden": "true", children: "\u2715" }),
          negative
        ] }, negative))
      ] }) : null
    ] }) : null,
    steps.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h4", { className: "pp-fishing-card-title", children: "\u64CD\u4F5C\uFF1A\u4ECE\u629B\u7AFF\u5230\u6536\u7EBF" }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("ol", { className: "pp-fishing-steps", children: steps.map((step, index) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("li", { className: "pp-fishing-step", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-step-num", children: index + 1 }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-step-text", children: step })
      ] }, `${index}:${step}`)) })
    ] }) : null,
    pitfalls.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h4", { className: "pp-fishing-card-title", children: "\u5E38\u89C1\u5751" }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("ul", { className: "pp-fishing-list", children: pitfalls.map((pitfall) => /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("li", { children: pitfall }, pitfall)) })
    ] }) : null,
    dishes.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("h4", { className: "pp-fishing-card-title", children: [
        "\u9493\u9C7C\u4E4B\u529B\u6599\u7406",
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { children: [
          dishes.length,
          " \u9053"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "pp-fishing-rows", children: dishes.map((dish) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-row-main", children: dish.name }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-row-meta", children: metaText([dish.tier === "" ? void 0 : `\u9493\u9C7C\u4E4B\u529B ${dish.tier}`, dish.duration]) })
      ] }, dish.name)) })
    ] }) : null,
    tips.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-card pp-fishing-card-gold", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h4", { className: "pp-fishing-card-title", children: "\u95EA\u5149\u9C7C" }),
      tips.map((tip) => /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(TipLine, { tip }, tip.text))
    ] }) : null
  ] }) });
}
function waterFishMeta(fish) {
  return metaText([fish.time, fish.season, fish.weather]) || fish.water || "\u65F6\u6BB5\u4EE5\u6E38\u620F\u5185\u4E3A\u51C6";
}
function WaterCard({ water }) {
  const fish = asList(water.fish);
  const tips = asList(water.tips);
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("article", { className: "pp-fishing-water", "data-fishing-water": water.id, children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("header", { className: "pp-fishing-water-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h4", { className: "pp-fishing-water-name", children: water.name }),
      water.access ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-access", children: water.access }) : null
    ] }),
    water.howTo ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "pp-fishing-water-how", children: water.howTo }) : null,
    fish.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("ul", { className: "pp-fishing-fishes", children: fish.map((entry, index) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("li", { className: "pp-fishing-fish", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-fish-name", children: entry.name }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-fish-meta", children: waterFishMeta(entry) })
    ] }, `${water.id}:${entry.name}:${index}`)) }) : null,
    tips.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "pp-fishing-water-tips", children: tips.map((tip) => /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(TipLine, { tip }, tip.text)) }) : null
  ] });
}
function SpotsSection({ waters }) {
  const list = asList(waters);
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(SectionShell, { id: "spots", index: "02", title: "\u9C7C\u70B9", note: "\u4E94\u7C7B\u6C34\u57DF \xB7 \u4EE3\u8868\u9C7C", children: [
    list.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(EmptySectionNote, { children: "\u9C7C\u70B9\u8D44\u6599\u8FD8\u6CA1\u6574\u7406\u597D\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "pp-fishing-waters", children: list.map((water) => /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(WaterCard, { water }, water.id)) }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "pp-fishing-note", children: "\u81EA\u5EFA\u6216\u6539\u9020\u7684\u6C34\u57DF\u7B97\u54EA\u4E00\u7C7B\uFF0C\u516C\u5F00\u5BA2\u6237\u7AEF\u8868\u65E0\u6CD5\u786E\u8BA4\uFF1B\u60F3\u7A33\u5B9A\u9493\u76EE\u6807\u9C7C\uFF0C\u4F18\u5148\u5929\u7136\u6C34\u57DF\u3002" })
  ] });
}
function parsePondSizes(size) {
  if (typeof size !== "string") return [];
  const ponds = [];
  for (const match of size.matchAll(/(\d+)\s*[×xX]\s*(\d+)/g)) {
    const w = Number(match[1]);
    const h = Number(match[2]);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) ponds.push({ w, h });
  }
  return ponds;
}
function PondDiagram({ diagram }) {
  const parsed = parsePondSizes(diagram.size);
  const ponds = parsed.length > 0 ? parsed : [{ w: 13, h: 13 }];
  const gap = diagram.gap;
  const shortGap = gap?.match(/\d[\d\s～~\-–]*格/)?.[0].replace(/\s+/g, " ").trim();
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("figure", { className: "pp-fishing-diagram", "data-fishing-diagram": diagram.id, children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("figcaption", { className: "pp-fishing-diagram-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-diagram-title", children: diagram.title }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-diagram-size", children: diagram.size })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-pond-stage", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "pp-fishing-pond-row", children: ponds.map((pond, index) => {
        return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(import_react4.Fragment, { children: [
          index > 0 && gap ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
            "div",
            {
              className: "pp-fishing-gap",
              "data-fishing-gap": "between",
              role: "note",
              "aria-label": gap,
              title: gap,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-gap-arrow", "aria-hidden": "true", children: "\u2194" }),
                /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-gap-text", children: shortGap ?? gap })
              ]
            }
          ) : null,
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "pp-fishing-pond-wrap", style: { flexGrow: pond.w }, children: /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
            "div",
            {
              className: "pp-fishing-pond",
              style: { aspectRatio: `${pond.w} / ${pond.h}` },
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-pond-edge", "aria-hidden": "true" }),
                /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: "pp-fishing-pond-label", children: [
                  pond.w,
                  " \xD7 ",
                  pond.h
                ] })
              ]
            }
          ) })
        ] }, `${pond.w}x${pond.h}:${index}`);
      }) }),
      ponds.length === 1 && gap ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-gap pp-fishing-gap-below", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-gap-arrow", "aria-hidden": "true", children: "\u2194" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { children: gap })
      ] }) : null
    ] }),
    diagram.caption ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "pp-fishing-diagram-caption", children: diagram.caption }) : null
  ] });
}
function PondSection({ pond }) {
  const params = asList(pond?.params);
  const diagrams = asList(pond?.diagrams);
  const comparison = asList(pond?.comparison);
  const cycleSteps = asList(pond?.cycle?.steps);
  const cautions = asList(pond?.cautions);
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SectionShell, { id: "pond", index: "03", title: "\u6E14\u573A", note: "\u793E\u533A\u5B9E\u6D4B \xB7 \u7167\u7740\u6446", children: pond === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(EmptySectionNote, { children: "\u6E14\u573A\u8D44\u6599\u8FD8\u6CA1\u6574\u7406\u597D\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(import_jsx_runtime7.Fragment, { children: [
    params.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "pp-fishing-params", children: params.map((param) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-param", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-param-label", children: param.label }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: "pp-fishing-param-value", children: [
        param.value,
        param.unit ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("small", { children: param.unit }) : null,
        param.measured === true ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(MeasuredBadge, {}) : null
      ] })
    ] }, param.label)) }) : null,
    diagrams.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { children: diagrams.map((diagram) => /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(PondDiagram, { diagram }, diagram.id)) }) : null,
    comparison.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("h4", { className: "pp-fishing-card-title", children: [
        "\u5BF9\u7167\u7ED3\u679C",
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { children: "\u793E\u533A\u5BF9\u7167\u5B9E\u9A8C" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "pp-fishing-rows", children: comparison.map((row2) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-row-main", children: row2.label }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-row-meta", children: row2.detail })
      ] }, row2.label)) })
    ] }) : null,
    cycleSteps.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h4", { className: "pp-fishing-card-title", children: "\u5FAA\u73AF\u6E14\u573A" }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("ol", { className: "pp-fishing-steps", children: cycleSteps.map((step, index) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("li", { className: "pp-fishing-step", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-step-num", children: index + 1 }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-step-text", children: step })
      ] }, `${index}:${step}`)) }),
      pond.cycle?.note ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "pp-fishing-note", children: pond.cycle.note }) : null
    ] }) : null,
    cautions.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h4", { className: "pp-fishing-card-title", children: "\u6CE8\u610F" }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("ul", { className: "pp-fishing-list", children: cautions.map((caution) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("li", { children: [
        caution.text,
        caution.measured === true ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(MeasuredBadge, {}) : null
      ] }, caution.text)) })
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "pp-fishing-note", children: "\u6E14\u573A\u6570\u5B57\u6765\u81EA\u73A9\u5BB6\u5BF9\u7167\u5B9E\u9A8C\uFF0C\u7248\u672C\u66F4\u65B0\u540E\u53EF\u80FD\u53D8\u5316\u3002" })
  ] }) });
}
function ValueSection(props) {
  const top = asList(props.value?.top);
  const weatherFish = asList(props.value?.weatherFish);
  const notes = asList(props.value?.notes);
  const currency = props.value?.currency ?? "\u788E\u94B1";
  const milestones = asList(props.collect?.milestones);
  const uses = asList(props.collect?.uses);
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(SectionShell, { id: "value", index: "04", title: "\u6536\u76CA", note: "\u9AD8\u4EF7\u9C7C \xB7 \u6536\u96C6", children: [
    top.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("h4", { className: "pp-fishing-card-title", children: [
        "\u9AD8\u4EF7\u9C7C",
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { children: [
          top.length,
          " \u6761"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-rank-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { children: "\u9C7C\u540D / \u6C34\u57DF \xB7 \u65F6\u6BB5 \xB7 \u5B63\u8282" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { children: "\u57FA\u7840\u4EF7" })
      ] }),
      top.map((row2, index) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-rank", "data-top": index < 3 ? "true" : void 0, children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-rank-main", children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: "pp-fishing-rank-name", children: [
            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-rank-no", children: index + 1 }),
            row2.fish
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-rank-meta", children: metaText([row2.water, row2.time, row2.season]) || "\u6C34\u57DF\u4EE5\u56FE\u9274\u4E3A\u51C6" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: "pp-fishing-rank-price", children: [
          row2.price,
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("small", { children: currency })
        ] })
      ] }, `${row2.fish}:${index}`))
    ] }) : null,
    notes.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h4", { className: "pp-fishing-card-title", children: "\u57FA\u7840\u4EF7\u53E3\u5F84" }),
      notes.map((note) => /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "pp-fishing-note", children: note }, note))
    ] }) : null,
    weatherFish.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("h4", { className: "pp-fishing-card-title", children: [
        "\u5929\u6C14\u4E0E\u65F6\u6BB5\u9650\u5B9A",
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { children: [
          weatherFish.length,
          " \u6761"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "pp-fishing-weathers", children: weatherFish.map((fish) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-weather", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-weather-name", children: fish.fish }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-weather-meta", children: metaText([fish.weather, fish.time, fish.season]) || fish.water || "\u9650\u5B9A\u6761\u4EF6\u4EE5\u6E38\u620F\u5185\u4E3A\u51C6" })
      ] }, fish.fish)) })
    ] }) : null,
    props.collect !== void 0 || milestones.length > 0 || uses.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h4", { className: "pp-fishing-card-title", children: "\u6536\u96C6\u4E0E\u7528\u9014" }),
      props.collect?.donate ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "pp-fishing-text", children: props.collect.donate }) : null,
      milestones.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(import_jsx_runtime7.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h5", { className: "pp-fishing-subtitle", children: "\u6536\u96C6\u91CC\u7A0B\u7891" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "pp-fishing-rows", children: milestones.map((milestone) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: "pp-fishing-row-main", children: [
            milestone.count,
            " \u79CD"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-row-meta", children: milestone.reward })
        ] }, `${milestone.count}:${milestone.reward}`)) })
      ] }) : null,
      props.collect?.fourSeasons ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("p", { className: "pp-fishing-note", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("b", { children: "\u5B63\u8282\u6536\u96C6\uFF1A" }),
        props.collect.fourSeasons
      ] }) : null,
      uses.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(import_jsx_runtime7.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h5", { className: "pp-fishing-subtitle", children: "\u591A\u4F59\u7684\u9C7C" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("ul", { className: "pp-fishing-list", children: uses.map((use) => /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("li", { children: use }, use)) })
      ] }) : null
    ] }) : null,
    top.length === 0 && weatherFish.length === 0 && notes.length === 0 && props.collect === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(EmptySectionNote, { children: "\u6536\u76CA\u8D44\u6599\u8FD8\u6CA1\u6574\u7406\u597D\u3002" }) : null
  ] });
}
function SourcesFooter(props) {
  const list = asList(props.sources);
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("footer", { className: "pp-fishing-foot", children: [
    props.note ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "pp-fishing-note", children: props.note }) : null,
    list.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "pp-fishing-sources", children: list.map((source) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
      "a",
      {
        className: "pp-fishing-source",
        href: source.url,
        target: "_blank",
        rel: "noreferrer noopener",
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-source-name", children: source.name }),
          source.note ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "pp-fishing-source-note", children: source.note }) : null
        ]
      },
      `${source.name}:${source.url}`
    )) }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "pp-fishing-foot-note", children: "\u793E\u533A\u6574\u7406\uFF0C\u7248\u672C\u5DEE\u5F02\u4EE5\u6E38\u620F\u5185\u4E3A\u51C6" })
  ] });
}
function FishingGuide({ snapshot, onBack }) {
  const [spy, dispatch] = (0, import_react4.useReducer)(reduceScrollSpy, INITIAL_SCROLL_SPY);
  const active = spy.active;
  const spyRef = (0, import_react4.useRef)(INITIAL_SCROLL_SPY);
  const scrollRef = (0, import_react4.useRef)(null);
  const timerRef = (0, import_react4.useRef)(null);
  const stopJumpRef = (0, import_react4.useRef)(null);
  const apply2 = (action) => {
    const next = reduceScrollSpy(spyRef.current, action);
    if (next === spyRef.current) return;
    spyRef.current = next;
    dispatch(action);
  };
  (0, import_react4.useEffect)(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const update = () => {
      if (spyRef.current.jumping !== null) return;
      const sections = Array.from(scroller.querySelectorAll("[data-fishing-section]"));
      if (sections.length === 0) return;
      const canScroll = scroller.scrollHeight > scroller.clientHeight + 4;
      if (canScroll && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) {
        apply2({ type: "scroll", id: "value" });
        return;
      }
      const line = scroller.getBoundingClientRect().top + 28;
      let next = sections[0].dataset.fishingSection;
      for (const section of sections) {
        if (section.getBoundingClientRect().top > line) break;
        next = section.dataset.fishingSection;
      }
      apply2({ type: "scroll", id: next });
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    return () => scroller.removeEventListener("scroll", update);
  }, [snapshot]);
  const endJump = () => {
    if (spyRef.current.jumping === null) return;
    stopJumpRef.current?.();
    stopJumpRef.current = null;
    apply2({ type: "settle" });
  };
  const armJumpTimer = (ms) => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(endJump, ms);
  };
  const jump = (id) => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const target = findSection(scroller, id);
    if (!target) return;
    stopJumpRef.current?.();
    stopJumpRef.current = null;
    apply2({ type: "activate", id });
    const onJumpScroll = () => {
      armJumpTimer(140);
    };
    const onScrollEnd = () => {
      endJump();
    };
    scroller.addEventListener("scroll", onJumpScroll, { passive: true });
    scroller.addEventListener("scrollend", onScrollEnd);
    stopJumpRef.current = () => {
      scroller.removeEventListener("scroll", onJumpScroll);
      scroller.removeEventListener("scrollend", onScrollEnd);
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
    target.scrollIntoView({ behavior: preferredScrollBehavior(), block: "start" });
    armJumpTimer(260);
  };
  (0, import_react4.useEffect)(() => () => {
    stopJumpRef.current?.();
    stopJumpRef.current = null;
  }, []);
  const usable = snapshot ?? null;
  if (usable === null) {
    return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-root", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(FishingStyles, {}),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(FishingHead, { onBack }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "pp-fishing-scroll pp-fishing-scroll-center", children: /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-empty", "data-fishing-empty": "data", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "pp-fishing-empty-mark", "aria-hidden": "true", children: "\u25C7" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "pp-fishing-empty-title", children: "\u653B\u7565\u6570\u636E\u6682\u65F6\u4E0D\u53EF\u7528" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "pp-fishing-empty-hint", children: "\u9493\u9C7C\u5927\u5E08\u7684\u793E\u533A\u6574\u7406\u8FD8\u6CA1\u540C\u6B65\u5B8C\u6210\uFF0C\u7A0D\u540E\u518D\u56DE\u6765\u770B\u770B\u3002" }),
        onBack ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { type: "button", className: "pp-fishing-empty-action", onClick: onBack, children: "\u8FD4\u56DE\u653B\u7565" }) : null
      ] }) })
    ] });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(FishingStyles, {}),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(FishingHead, { onBack }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("nav", { className: "pp-fishing-anchors", "aria-label": "\u9493\u9C7C\u653B\u7565\u5206\u533A", children: SECTIONS.map((section) => /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
      "button",
      {
        type: "button",
        className: "pp-fishing-anchor",
        "data-fishing-anchor": section.id,
        "data-active": active === section.id ? "true" : void 0,
        "aria-current": active === section.id ? "true" : void 0,
        onClick: () => jump(section.id),
        children: section.label
      },
      section.id
    )) }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "pp-fishing-scroll", ref: scrollRef, children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(StartSection, { start: usable.start }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SpotsSection, { waters: usable.waters }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(PondSection, { pond: usable.pond }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(ValueSection, { value: usable.value, collect: usable.collect }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SourcesFooter, { sources: usable.sources, note: usable.note })
    ] })
  ] });
}

// src/client/views/FlowerFamilyList.tsx
var import_react6 = require("react");

// src/client/views/flower-styles.tsx
var import_react5 = require("react");
var import_jsx_runtime8 = require("react/jsx-runtime");
function FlowerImg(props) {
  const [failed, setFailed] = (0, import_react5.useState)(false);
  if (!props.src || failed) return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_jsx_runtime8.Fragment, { children: props.fallback });
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
    "img",
    {
      className: props.className,
      src: props.src,
      alt: props.alt ?? "",
      loading: "lazy",
      referrerPolicy: "no-referrer",
      onError: () => setFailed(true)
    }
  );
}
function FlowerStyles() {
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("style", { children: FLOWER_CSS });
}
var FLOWER_CSS = `
.pp-flower-root{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;
  color:${C.ink};background:radial-gradient(130% 80% at 8% -8%,${C.paper} 0%,${C.cream} 46%,#F3E4CB 100%);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,system-ui,sans-serif;}
.pp-flower-root *,.pp-flower-root *::before,.pp-flower-root *::after{box-sizing:border-box;}
.pp-flower-root::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.55;
  background-image:radial-gradient(rgba(181,119,49,.12) .8px,transparent 1.1px),radial-gradient(rgba(181,119,49,.08) .8px,transparent 1.2px);
  background-size:17px 17px,29px 29px;background-position:3px 5px,11px 19px;}

.pp-flower-head{position:relative;z-index:1;display:flex;align-items:center;gap:9px;padding:14px 14px 9px;flex:none;min-width:0;}
.pp-flower-heading{min-width:0;display:flex;flex-direction:column;gap:2px;}
.pp-flower-title{margin:0;font-size:17px;font-weight:800;letter-spacing:.1em;line-height:1.2;color:${C.ink};}
.pp-flower-sub{font-size:10.5px;color:${C.inkSoft};letter-spacing:.04em;line-height:1.45;}
.pp-flower-back{flex:none;width:30px;height:30px;display:grid;place-items:center;border-radius:10px;
  border:1px solid rgba(211,188,142,.9);background:rgba(255,253,246,.72);color:${C.inkSoft};
  font-family:inherit;font-size:15px;line-height:1;cursor:pointer;
  transition:color .14s ease,border-color .14s ease,background .14s ease;}
.pp-flower-back:hover{color:${C.ink};border-color:${C.gold};background:${C.paper};}

.pp-flower-scroll{position:relative;z-index:1;flex:1;overflow-y:auto;overflow-x:hidden;padding:2px 14px 20px;}
.pp-flower-scroll::-webkit-scrollbar{width:6px;}
.pp-flower-scroll::-webkit-scrollbar-thumb{background:rgba(181,119,49,.28);border-radius:99px;}
.pp-flower-scroll::-webkit-scrollbar-track{background:transparent;}

.pp-flower-module{display:flex;align-items:center;gap:12px;width:100%;padding:14px;border-radius:20px;
  text-align:left;cursor:pointer;overflow:hidden;font-family:inherit;color:${C.ink};
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.95);
  box-shadow:0 12px 30px rgba(6,12,24,.10),inset 0 1px 0 #fff;
  transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease;}
.pp-flower-module:hover{transform:translateY(-2px);border-color:rgba(245,200,75,.95);
  box-shadow:0 16px 34px rgba(6,12,24,.16),inset 0 1px 0 #fff;}
.pp-flower-module:active{transform:translateY(0) scale(.99);}
.pp-flower-module-icon{width:52px;height:52px;flex:none;display:grid;place-items:center;border-radius:16px;
  font-size:24px;color:${C.brown};
  background:radial-gradient(circle at 50% 38%,#FFFDF6 0%,#F5E8CE 100%);
  border:1px solid rgba(211,188,142,.8);box-shadow:inset 0 1px 0 #fff;}
.pp-flower-module-main{min-width:0;flex:1;display:flex;flex-direction:column;gap:4px;}
.pp-flower-module-title{font-size:15px;font-weight:800;letter-spacing:.05em;color:${C.ink};}
.pp-flower-module-desc{font-size:11px;line-height:1.55;color:${C.inkSoft};}
.pp-flower-module-go{flex:none;font-size:20px;line-height:1;color:${C.brown};opacity:.75;}

.pp-flower-rules{margin:0 0 12px;border-radius:16px;overflow:hidden;
  background:rgba(245,200,75,.14);border:1px solid rgba(181,119,49,.28);}
.pp-flower-rules-toggle{display:flex;align-items:center;gap:8px;width:100%;padding:9px 12px;border:0;
  background:none;cursor:pointer;text-align:left;font-family:inherit;font-size:11.5px;font-weight:800;color:${C.ink};}
.pp-flower-rules-toggle:hover{background:rgba(245,200,75,.14);}
.pp-flower-rules-caret{display:inline-block;flex:none;font-size:10px;color:${C.brown};transition:transform .16s ease;}
.pp-flower-rules-toggle[aria-expanded="true"] .pp-flower-rules-caret{transform:rotate(90deg);}
.pp-flower-rules-body{padding:0 14px 11px;font-size:11px;line-height:1.7;color:${C.inkSoft};}
.pp-flower-rules-list{margin:0;padding-left:16px;}
.pp-flower-rules-list li::marker{color:${C.brown};}
.pp-flower-rules-list li + li{margin-top:2px;}
.pp-flower-rules-note{margin:7px 0 0;padding-top:7px;border-top:1px dashed rgba(211,188,142,.85);
  font-size:10.5px;line-height:1.65;color:${C.inkSoft};}

.pp-flower-layouts{margin:10px 0 0;padding-top:10px;border-top:1px dashed rgba(211,188,142,.85);}
.pp-flower-layout-lead{margin:0 0 8px;font-size:10.5px;line-height:1.65;color:${C.inkSoft};}
.pp-flower-layout-lead b{color:${C.brown};font-weight:700;}
.pp-flower-layouts-group{margin:12px 0 6px;font-size:10.5px;font-weight:800;letter-spacing:.08em;
  color:${C.brown};}
.pp-flower-layouts-section:first-child .pp-flower-layouts-group{margin-top:4px;}
.pp-flower-layout-list{display:flex;flex-direction:column;gap:8px;}
.pp-flower-layout{margin:0;padding:9px 10px 10px;border-radius:14px;
  background:rgba(255,253,246,.92);border:1px solid rgba(211,188,142,.9);
  box-shadow:0 4px 12px rgba(122,101,80,.06);}
.pp-flower-layout[data-warn="true"]{border-color:rgba(225,98,74,.55);background:rgba(255,246,242,.95);}
.pp-flower-layout-head{display:flex;align-items:baseline;gap:8px;margin-bottom:7px;}
.pp-flower-layout-title{font-size:11.5px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-flower-layout[data-warn="true"] .pp-flower-layout-title{color:${C.coral};}
.pp-flower-layout-warn{display:inline-grid;place-items:center;width:13px;height:13px;border-radius:50%;
  background:rgba(225,98,74,.16);color:${C.coral};font-size:10px;font-weight:900;line-height:1;
  transform:translateY(-1px);}
.pp-flower-layout-fit{font-size:9.5px;color:${C.inkSoft};}
.pp-flower-layout[data-warn="true"] .pp-flower-layout-fit{color:${C.coral};}
.pp-flower-plot{display:grid;grid-template-columns:repeat(var(--cols,6),34px);gap:4px;}
.pp-flower-cell{display:flex;align-items:center;justify-content:center;aspect-ratio:1;
  border-radius:5px;font-style:normal;}
.pp-flower-cell[data-kind="a"]{background:linear-gradient(180deg,#FFFDF6,${C.cream});
  border:1px solid rgba(211,188,142,.95);}
.pp-flower-cell[data-kind="b"]{background:linear-gradient(180deg,#EAF6FB,${C.sky});border:1px solid rgba(85,106,208,.28);}
.pp-flower-cell[data-kind="r"]{background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.5);}
.pp-flower-cell[data-kind="gap"]{border:1px dashed rgba(181,119,49,.55);background:rgba(255,255,255,.35);}
.pp-flower-cell-mark{font-size:9px;font-weight:800;font-style:normal;color:${C.inkSoft};line-height:1;}
.pp-flower-cell[data-kind="b"] .pp-flower-cell-mark{color:${C.blue};}
.pp-flower-cell[data-kind="r"] .pp-flower-cell-mark{color:${C.brown};}
.pp-flower-layout-note{margin:6px 0 0;font-size:10px;line-height:1.6;color:${C.inkSoft};}

.pp-flower-family-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;}
.pp-flower-family-card{display:flex;align-items:center;gap:9px;min-width:0;padding:10px;border-radius:16px;
  text-align:left;cursor:pointer;font-family:inherit;color:${C.ink};
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.95);
  box-shadow:0 6px 16px rgba(122,101,80,.10),inset 0 1px 0 #fff;
  transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease;}
.pp-flower-family-card:hover{transform:translateY(-2px);border-color:rgba(245,200,75,.95);
  box-shadow:0 10px 22px rgba(122,101,80,.18),inset 0 1px 0 #fff;}
.pp-flower-family-card:active{transform:translateY(0) scale(.985);}
.pp-flower-family-icon,.pp-flower-family-iconfb{width:42px;height:42px;flex:none;border-radius:12px;
  object-fit:contain;border:1px solid rgba(211,188,142,.9);
  background:linear-gradient(150deg,#F6E9CF,#EFDDB8);}
.pp-flower-family-iconfb{display:grid;place-items:center;font-size:16px;font-weight:800;color:#FFFDF6;
  text-shadow:0 1px 2px rgba(58,46,34,.28);}
.pp-flower-family-main{min-width:0;display:flex;flex-direction:column;gap:3px;}
.pp-flower-family-name{font-size:12.5px;font-weight:800;letter-spacing:.04em;line-height:1.25;color:${C.ink};
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.pp-flower-family-count{font-size:10px;color:${C.inkSoft};font-variant-numeric:tabular-nums;}

.pp-flower-pills{position:relative;z-index:1;flex:none;display:flex;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;
  padding:2px 14px 9px;scrollbar-width:none;-webkit-overflow-scrolling:touch;}
.pp-flower-pills::-webkit-scrollbar{display:none;}
.pp-flower-pill{flex:none;padding:4px 10px;border-radius:99px;cursor:pointer;font-family:inherit;font-size:11px;
  font-weight:600;color:${C.inkSoft};background:rgba(255,253,246,.85);
  border:1px solid rgba(211,188,142,.85);
  transition:background .14s ease,color .14s ease,border-color .14s ease,box-shadow .14s ease;}
.pp-flower-pill:hover{color:${C.ink};border-color:${C.gold};}
.pp-flower-pill[data-active="true"]{color:${C.ink};font-weight:800;border-color:${C.goldDeep};
  background:linear-gradient(180deg,#FFE9A8,${C.gold});box-shadow:0 2px 6px rgba(122,101,80,.16);}

.pp-flower-tier{margin-bottom:14px;}
.pp-flower-tier:last-child{margin-bottom:2px;}
.pp-flower-tier-head{display:flex;align-items:center;gap:7px;margin:0 2px 8px;font-size:12px;font-weight:800;
  letter-spacing:.06em;color:${C.ink};}
.pp-flower-tier-head::before{content:"";width:6px;height:6px;flex:none;transform:rotate(45deg);border-radius:1px;
  background:linear-gradient(140deg,${C.gold},${C.brown});box-shadow:0 0 0 2px rgba(245,200,75,.16);}
.pp-flower-tier-count{flex:none;font-size:10px;font-weight:600;color:${C.inkSoft};letter-spacing:.02em;
  font-variant-numeric:tabular-nums;}
.pp-flower-tier-head::after{content:"";flex:1;height:1px;margin-left:3px;
  background:linear-gradient(90deg,rgba(181,119,49,.3),rgba(181,119,49,0));}
.pp-flower-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px;}

.pp-flower-card{position:relative;display:flex;flex-direction:column;gap:5px;min-width:0;padding:7px 6px 8px;
  border-radius:14px;cursor:pointer;text-align:left;font-family:inherit;color:${C.ink};
  background:rgba(255,253,246,.92);border:1px solid rgba(211,188,142,.82);
  transition:transform .14s ease,border-color .14s ease,box-shadow .14s ease,opacity .14s ease,background .14s ease;}
.pp-flower-card:hover{transform:translateY(-2px);border-color:${C.gold};box-shadow:0 6px 14px rgba(122,101,80,.14);}
.pp-flower-card:active{transform:scale(.97);}
.pp-flower-card[data-active="true"]{border-color:${C.gold};background:linear-gradient(180deg,${C.paper} 0%,#FFF4D6 100%);
  box-shadow:0 0 0 2px rgba(245,200,75,.55),0 8px 18px rgba(122,101,80,.16);}
.pp-flower-card[data-dim="true"]{opacity:.38;}
.pp-flower-cardimg{position:relative;display:grid;place-items:center;width:100%;aspect-ratio:1;overflow:hidden;
  border-radius:10px;border:1px solid rgba(211,188,142,.62);
  background:linear-gradient(160deg,#F6E9CF,#EFDDB8);}
.pp-flower-card[data-tier="blue"] .pp-flower-cardimg{background:linear-gradient(160deg,#E3F2FA,#C3E0F2);}
.pp-flower-card[data-tier="purple"] .pp-flower-cardimg{background:linear-gradient(160deg,#EFE7F8,#DCCBEF);}
.pp-flower-card[data-tier="gold"] .pp-flower-cardimg{background:linear-gradient(160deg,#FFF3CF,${C.gold});}
.pp-flower-cardimg img{display:block;width:100%;height:100%;object-fit:contain;}
.pp-flower-imgfb{display:grid;place-items:center;width:100%;height:100%;font-size:18px;font-weight:800;
  color:#FFFDF6;text-shadow:0 1px 2px rgba(58,46,34,.28);}
.pp-flower-cardname{font-size:10.5px;font-weight:700;line-height:1.35;text-align:center;color:${C.ink};
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;}

.pp-flower-origin{margin-top:auto;padding-top:2px;font-size:9px;line-height:1.35;text-align:center;
  color:${C.inkSoft};word-break:break-word;}

.pp-flower-tip{position:absolute;z-index:6;width:196px;pointer-events:none;
  padding:9px 11px 10px;border-radius:12px;background:rgba(255,253,246,.98);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 10px 24px rgba(58,46,34,.18);
  display:flex;flex-direction:column;gap:6px;}
.pp-flower-tip::after{content:"";position:absolute;left:50%;width:8px;height:8px;background:inherit;
  border:1px solid rgba(211,188,142,.9);transform:translateX(-50%) rotate(45deg);}
.pp-flower-tip[data-side="above"]::after{bottom:-5px;border-top:0;border-left:0;}
.pp-flower-tip[data-side="below"]::after{top:-5px;border-bottom:0;border-right:0;}
.pp-flower-tip-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;}
.pp-flower-tip-head b{font-size:11.5px;font-weight:800;color:${C.ink};}
.pp-flower-tip-head span{font-size:9px;font-weight:700;color:${C.brown};letter-spacing:.06em;}
.pp-flower-gate{position:absolute;top:7px;right:7px;z-index:2;padding:1px 6px;border-radius:999px;
  font-size:8.5px;font-weight:800;letter-spacing:.02em;color:#8A5A18;
  background:rgba(245,200,75,.9);border:1px solid rgba(181,119,49,.5);}
.pp-flower-gate-season{top:24px;color:#3F5A93;background:rgba(143,211,232,.85);border-color:rgba(85,106,208,.35);}
.pp-flower-tip-gate{margin:0;padding:4px 7px;border-radius:8px;font-size:9px;line-height:1.45;
  background:rgba(245,200,75,.24);border:1px solid rgba(181,119,49,.4);}
.pp-flower-tip-gate b{font-weight:800;color:#8A5A18;}
.pp-flower-tip-season{background:rgba(143,211,232,.24);border-color:rgba(85,106,208,.32);}
.pp-flower-tip-season b{color:#3F5A93;}
.pp-flower-tip-regions{display:flex;flex-wrap:wrap;gap:4px;}
.pp-flower-tip-regions span{padding:1.5px 7px;border-radius:999px;font-size:9px;font-weight:700;
  color:${C.brown};background:rgba(245,200,75,.22);border:1px solid rgba(211,188,142,.7);}
.pp-flower-tip-islands{display:flex;flex-wrap:wrap;gap:4px;margin:0;padding:0;list-style:none;}
.pp-flower-tip-islands li{padding:1.5px 6px;border-radius:999px;font-size:9px;color:${C.inkSoft};
  background:rgba(143,211,232,.16);border:1px solid rgba(143,211,232,.5);}
.pp-flower-tip-islands .pp-flower-tip-more{background:none;border-color:transparent;color:${C.brown};}
.pp-flower-tip-note{margin:0;font-size:9px;line-height:1.5;color:${C.inkSoft};}
.pp-flower-parents{display:flex;flex-wrap:wrap;justify-content:center;gap:4px;margin-top:auto;padding-top:3px;}
.pp-flower-parent{display:inline-flex;align-items:center;gap:3px;min-width:0;max-width:100%;
  padding:2px 6px 2px 2px;border-radius:99px;font-size:9px;font-weight:600;color:${C.inkSoft};
  background:rgba(245,200,75,.14);border:1px solid rgba(181,119,49,.28);}
.pp-flower-parentimg{width:18px;height:18px;flex:none;border-radius:50%;object-fit:contain;
  background:linear-gradient(150deg,#F6E9CF,#EFDDB8);border:1px solid rgba(211,188,142,.7);}
span.pp-flower-parentimg{display:grid;place-items:center;font-size:8px;font-weight:800;color:#FFFDF6;
  text-shadow:0 1px 1px rgba(58,46,34,.3);}
.pp-flower-parentname{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:72px;}
.pp-flower-tag{position:absolute;top:5px;right:5px;z-index:1;padding:0 5px;border-radius:99px;
  font-size:8.5px;font-weight:800;line-height:1.6;letter-spacing:.04em;color:${C.ink};pointer-events:none;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.38);
  box-shadow:0 1px 3px rgba(122,101,80,.18);}

.pp-flower-empty{padding:44px 18px;text-align:center;color:${C.inkSoft};}
.pp-flower-empty-mark{width:42px;height:42px;margin:0 auto 10px;border-radius:50%;display:grid;place-items:center;
  font-size:18px;color:${C.brown};background:rgba(245,200,75,.18);border:1px dashed rgba(181,119,49,.5);}
.pp-flower-empty-title{margin:0;font-size:13px;font-weight:800;color:${C.ink};}
.pp-flower-empty-hint{margin:6px 0 0;font-size:11px;line-height:1.6;color:${C.inkSoft};}

.pp-flower-root button:focus-visible{outline:2px solid rgba(245,200,75,.9);outline-offset:2px;}
@media (max-width:300px){
  .pp-flower-family-grid{gap:8px;}
  .pp-flower-family-card{padding:8px;gap:7px;}
  .pp-flower-family-icon,.pp-flower-family-iconfb{width:34px;height:34px;border-radius:10px;}
  .pp-flower-grid{grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:7px;}
}
`;

// src/shared/flower-rules.js
var FLOWER_RULES = [
  { title: "\u540C\u54C1\u79CD\u3001\u914D\u65B9\u5185\u76F8\u90BB", text: "\u516B\u4E2A\u65B9\u5411\u90FD\u7B97\u76F8\u90BB\uFF1B\u767E\u5408\u53EA\u80FD\u914D\u767E\u5408\uFF0C\u989C\u8272\u8981\u7B26\u5408\u914D\u65B9\u8868\u3002" },
  { title: "\u9010\u682A\u5224\u5B9A", text: "\u88AB\u6D47\u8FC7\u6C34\u7684\u82B1\u4F1A\u6570\u5468\u56F4 8 \u683C\uFF1A\u6709\u51E0\u682A\u914D\u65B9\u5185\u7684\u4EB2\u672C\uFF0C\u5C31\u5224\u51E0\u6B21\u3002" },
  { title: "\u6BCF\u682A\u6BCF\u5929\u53EA\u6210\u4E00\u6B21", text: "\u4E00\u682A\u82B1\u5F53\u5929\u6700\u591A\u5192\u4E00\u6761\u65B0\u82B1\uFF0C\u4E0D\u4F1A\u540C\u65F6\u914D\u4E24\u682A\u3002" },
  { title: "\u5E7C\u82D7\u4E0D\u7B97", text: "\u521A\u79CD\u4E0B\u7684\u5E7C\u82D7\u4E0D\u80FD\u6742\u4EA4\uFF1B\u957F\u6210\u82B1\u82DE\u548C\u5F00\u82B1\u4E4B\u540E\u90FD\u53EF\u4EE5\u3002" },
  { title: "\u522B\u628A\u4E5D\u5BAB\u56F4\u6EE1", text: "\u4E2D\u5FC3\u682A\u56DB\u5468\u5168\u88AB\u5360\u6389\uFF0C\u81EA\u5DF1\u62FF\u4E0D\u5230\u7A7A\u5730\uFF0C\u4F1A\u635F\u5931 7\uFF5E8 \u6B21\u5224\u5B9A\u2014\u2014\u8FD9\u662F\u300C\u8D8A\u79CD\u8D8A\u4E0D\u51FA\u300D\u6700\u5E38\u89C1\u7684\u539F\u56E0\u3002" },
  { title: "\u6570\u91CF\u51B3\u5B9A\u6446\u6CD5", text: "\u4E24\u8272\u6570\u91CF\u63A5\u8FD1\u7528\u4E24\u6392\u4EA4\u66FF\uFF1B\u7A00\u6709\u53EA\u6709\u4E00\u4E24\u682A\uFF0C\u7528\u4E03\u767D\u56F4\u4E00\u3002" }
];
var FLOWER_LIMITS = "\u6BCF\u65E5\u6742\u4EA4\u4E0A\u9650\uFF08\u4E09\u6D4B\uFF09\uFF1A\u84DD 10 / \u7D2B 8 / \u91D1 6 \u682A\uFF1B\u91C7\u6458\u9000\u5316\uFF1A\u84DD 7 \u6B21\u3001\u7D2B 6 \u6B21\u3001\u91D1 5 \u6B21\u3002\u57FA\u7840\u82B1\u7530 240 \u6735\u81EA\u5DF1\u6D47\u5C31\u80FD\u5403\u6EE1\u4E0A\u9650\u3002";
var A = "a";
var B = "b";
var R = "r";
var G = "gap";
function row(kind, count) {
  return Array.from({ length: count }, () => kind);
}
var FLOWER_LAYOUTS = [
  {
    id: "strips",
    group: "common",
    title: "\u4E24\u6392\u4EA4\u66FF",
    fit: "\u4E24\u8272\u6570\u91CF\u63A5\u8FD1",
    cols: 6,
    cells: [...row(G, 6), ...row(A, 6), ...row(B, 6), ...row(G, 6)],
    note: "A\u3001B \u5404\u4E00\u6392\u8D34\u7740\u79CD\uFF0C\u4E0A\u4E0B\u7559\u7A7A\u884C\u3002\u4E2D\u95F4\u6BCF\u682A\u90FD\u6328\u7740\u5BF9\u9762\u4E24\u682A\uFF0C\u4E00\u5929\u80FD\u5224 4 \u6B21\uFF1B\u60F3\u591A\u79CD\u5C31\u628A\u4E24\u6392\u62C9\u957F\uFF0C\u65B0\u624B\u6700\u7A33\u3002"
  },
  {
    id: "corner",
    group: "common",
    title: "3\xD73 \u6316\u4E00\u89D2",
    fit: "\u540C\u8272\u81EA\u4EA4",
    cols: 3,
    cells: [A, A, G, A, A, A, A, A, A],
    note: "\u6574\u5757\u540C\u8272\uFF0C\u6316\u6389\u4E00\u4E2A\u89D2\u5F53\u51FA\u82BD\u53E3\uFF1B\u628A\u5355\u5143\u6A2A\u5411\u590D\u5236\uFF0C\u4E00\u6B21\u6D47\u6C34\u6B63\u597D\u76D6\u4F4F 9 \u683C\u3002\u81EA\u4EA4\u5347\u4E00\u6863\uFF08\u7D2B\u971E\u6708\u5B63 \u2192 \u9ED1\u7ED2\u6708\u5B63\uFF09\u7528\u5B83\u3002"
  },
  {
    id: "seven",
    group: "rare",
    title: "\u4E03\u767D\u56F4\u4E00",
    fit: "\u7A00\u6709\u53EA\u6709 1\uFF5E2 \u682A",
    cols: 3,
    cells: [G, A, A, A, R, A, A, A, A],
    note: "\u7A00\u6709\u653E\u4E2D\u5FC3\uFF0C7 \u682A\u666E\u901A\u82B1\u56F4\u4F4F\uFF0C\u7A7A\u51FA\u4E00\u89D2\uFF1A\u7A00\u6709\u8FD9\u4E00\u682A\u6BCF\u5929\u6700\u591A\u5224 7 \u6B21\u3002\u666E\u901A\u591A\u3001\u7A00\u6709\u5C11\u65F6\uFF0C\u6BD4\u56DB\u89D2\u7559\u7A7A\u66F4\u5212\u7B97\u3002"
  },
  {
    id: "rare-row",
    group: "rare",
    title: "\u6574\u6392\u66FF\u6362",
    fit: "\u7A00\u6709\u591F\u4E00\u6574\u6392",
    cols: 6,
    cells: [...row(G, 6), ...row(R, 6), ...row(A, 6), ...row(G, 6)],
    note: "\u628A\u4E24\u6392\u4EA4\u66FF\u91CC\u7684\u4E00\u6392\u6574\u6392\u6362\u6210\u7A00\u6709\uFF0C\u53E6\u4E00\u6392\u4FDD\u7559\u666E\u901A\uFF1A\u7A00\u6709\u6574\u6392\u90FD\u80FD\u5403\u5230\u5224\u5B9A\uFF0C\u666E\u901A\u90A3\u6392\u7EE7\u7EED\u7E41\u6B96\u3002"
  },
  {
    id: "full",
    group: "avoid",
    title: "\u4E5D\u5BAB\u56F4\u6EE1",
    fit: "\u522B\u8FD9\u6837\u6446",
    cols: 3,
    cells: [A, A, A, A, R, A, A, A, A],
    warn: true,
    note: "\u4E2D\u5FC3\u682A\u56DB\u4E2A\u65B9\u5411\u5168\u88AB\u5360\uFF0C\u81EA\u5DF1\u62FF\u4E0D\u5230\u7A7A\u5730\uFF0C\u76F4\u63A5\u635F\u5931 7\uFF5E8 \u6B21\u5224\u5B9A\u3002\u7559\u4E00\u4E2A\u7F3A\u53E3\uFF0C\u6BD4\u591A\u585E\u4E00\u682A\u5F3A\u3002"
  }
];

// src/client/views/flower-layouts.tsx
var import_jsx_runtime9 = require("react/jsx-runtime");
var LAYOUTS = FLOWER_LAYOUTS;
var GROUP_TITLES = [
  ["common", "\u5E38\u89C4\u6446\u6CD5"],
  ["rare", "\u7A00\u6709\u4E00\u65B9\u592A\u5C11\u65F6"],
  ["avoid", "\u522B\u8FD9\u6837\u6446"]
];
function PlotCell({ kind }) {
  const label = kind === "gap" ? "" : kind === "r" ? "\u7A00\u6709" : kind === "a" ? "A" : "B";
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "pp-flower-cell", "data-kind": kind, "data-flower-cell": kind, children: kind === "gap" ? null : /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("i", { className: "pp-flower-cell-mark", children: label }) });
}
function Plot({ layout }) {
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
    "figure",
    {
      className: "pp-flower-layout",
      "data-flower-layout": layout.id,
      "data-flower-layout-group": layout.group,
      "data-warn": layout.warn ? "true" : void 0,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("figcaption", { className: "pp-flower-layout-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "pp-flower-layout-title", children: layout.title }),
          layout.warn ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "pp-flower-layout-warn", children: "\xD7" }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "pp-flower-layout-fit", children: layout.fit })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
          "div",
          {
            className: "pp-flower-plot",
            style: { "--cols": layout.cols },
            "aria-hidden": "true",
            children: layout.cells.map((kind, index) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(PlotCell, { kind }, index))
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: "pp-flower-layout-note", children: layout.note })
      ]
    }
  );
}
function FlowerLayouts() {
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "pp-flower-layouts", "data-flower-layouts": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("p", { className: "pp-flower-layout-lead", children: [
      "\u5224\u5B9A\u662F\u6309\u682A\u7B97\u7684\uFF1A",
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("b", { children: "A / B" }),
      " \u662F\u4E24\u682A\u4EB2\u672C\u82B1\uFF0C",
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("b", { children: "\u865A\u7EBF\u683C" }),
      "\u662F\u7559\u51FA\u6765\u7684\u7A7A\u5730\u2014\u2014\u6BCF\u682A\u82B1\u5468\u56F4\u7A7A\u5F97\u8D8A\u591A\uFF0C\u80FD\u5224\u7684\u6B21\u6570\u8D8A\u591A\u3002"
    ] }),
    GROUP_TITLES.map(([group, title]) => {
      const layouts = LAYOUTS.filter((layout) => layout.group === group);
      if (layouts.length === 0) return null;
      return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "pp-flower-layouts-section", children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("h4", { className: "pp-flower-layouts-group", children: title }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "pp-flower-layout-list", "data-flower-layouts-group": group, children: layouts.map((layout) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(Plot, { layout }, layout.id)) })
      ] }, group);
    })
  ] });
}

// src/client/views/FlowerFamilyList.tsx
var import_jsx_runtime10 = require("react/jsx-runtime");
var RULES_TITLE = "\u600E\u4E48\u6742\u4EA4 \xB7 \u540C\u79CD\u76F8\u90BB\u3001\u7559\u7A7A\u4F4D\u3001\u6BCF\u5929\u6D47\u6C34";
function emptyColorById(flowers) {
  const colors = Array.isArray(flowers?.colors) ? flowers.colors : [];
  return new Map(colors.map((color) => [color.id, color]));
}
function familyThumb(family, byId) {
  const baseIds = Array.isArray(family.tiers?.base) ? family.tiers.base : [];
  for (const id of baseIds) {
    const color = byId.get(id);
    if (color) return color;
  }
  return null;
}
function familyCount(family) {
  if (typeof family.colorCount === "number" && Number.isFinite(family.colorCount)) {
    return family.colorCount;
  }
  let count = 0;
  for (const ids of Object.values(family.tiers ?? {})) {
    if (Array.isArray(ids)) count += ids.length;
  }
  return count;
}
function FlowerEmpty(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "pp-flower-empty", "data-flower-empty": props.kind, children: [
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "pp-flower-empty-mark", "aria-hidden": "true", children: "\u25C7" }),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: "pp-flower-empty-title", children: props.title }),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: "pp-flower-empty-hint", children: props.hint })
  ] });
}
function FlowerFamilyList({
  flowers,
  onPickFamily,
  onHome,
  rulesOpenDefault = false
}) {
  const [rulesOpen, setRulesOpen] = (0, import_react6.useState)(rulesOpenDefault);
  const families = Array.isArray(flowers?.families) ? flowers.families : [];
  const byId = emptyColorById(flowers);
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "pp-flower-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(FlowerStyles, {}),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "pp-flower-head", children: [
      onHome ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
        "button",
        {
          type: "button",
          className: "pp-flower-back",
          "data-flower-home": "true",
          "aria-label": "\u56DE\u5230\u653B\u7565\u9996\u9875",
          onClick: onHome,
          children: "\u2190"
        }
      ) : null,
      /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "pp-flower-heading", children: [
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("h2", { className: "pp-flower-title", children: "\u9C9C\u82B1\u6742\u4EA4" }),
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "pp-flower-sub", children: families.length > 0 ? `${families.length} \u4E2A\u82B1\u79CD \xB7 \u9009\u4E00\u4E2A\u770B\u56DB\u6BB5\u9636\u68AF` : "\u6309\u82B1\u79CD\u67E5\u770B\u56DB\u6BB5\u9636\u68AF" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "pp-flower-scroll", children: [
      /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("section", { className: "pp-flower-rules", "data-open": rulesOpen ? "true" : void 0, children: [
        /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
          "button",
          {
            type: "button",
            className: "pp-flower-rules-toggle",
            "aria-expanded": rulesOpen,
            onClick: () => setRulesOpen((open) => !open),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "pp-flower-rules-caret", "aria-hidden": "true", children: "\u25B8" }),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: RULES_TITLE })
            ]
          }
        ),
        rulesOpen ? /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "pp-flower-rules-body", "data-flower-rules-body": "true", children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("ul", { className: "pp-flower-rules-list", children: FLOWER_RULES.map((rule) => /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("li", { children: [
            rule.title,
            "\uFF1A",
            rule.text
          ] }, rule.title)) }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(FlowerLayouts, {}),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: "pp-flower-rules-note", children: FLOWER_LIMITS })
        ] }) : null
      ] }),
      families.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
        FlowerEmpty,
        {
          kind: "data",
          title: "\u82B1\u5349\u6570\u636E\u8FD8\u6CA1\u51C6\u5907\u597D",
          hint: "\u7B49\u661F\u5E03\u8C37\u5730\u7684\u6863\u6848\u540C\u6B65\u5B8C\u6210\u540E\uFF0C\u518D\u56DE\u6765\u770B\u770B\u82B1\u79CD\u5427\u3002"
        }
      ) : /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "pp-flower-family-grid", "data-flower-families": "true", children: families.map((family) => {
        const thumb = familyThumb(family, byId);
        const count = familyCount(family);
        return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
          "button",
          {
            type: "button",
            className: "pp-flower-family-card",
            "data-flower-family": family.id,
            "data-flower-colors": count,
            onClick: () => onPickFamily(family.id),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                FlowerImg,
                {
                  className: "pp-flower-family-icon",
                  src: thumb?.icon,
                  fallback: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "pp-flower-family-iconfb", "aria-hidden": "true", children: initialOf(family.name) })
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "pp-flower-family-main", children: [
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "pp-flower-family-name", children: family.name }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "pp-flower-family-count", children: [
                  count,
                  " \u8272"
                ] })
              ] })
            ]
          },
          family.id
        );
      }) })
    ] })
  ] });
}

// src/client/views/FlowerFamilyView.tsx
var import_react7 = require("react");

// src/shared/flower-guide.js
var TIERS = Object.freeze(["base", "blue", "purple", "gold"]);
var TIER_LABELS = Object.freeze({
  base: "\u57FA\u7840\u8272",
  blue: "\u84DD\u8272",
  purple: "\u7D2B\u8272",
  gold: "\u91D1\u8272"
});
var MAX_CHAIN_STEPS = 8;
var TIER_RANK = new Map(TIERS.map((tier, index) => [tier, index]));
function normalize(value) {
  return typeof value === "string" ? value.trim() : "";
}
function buildIndex(flowers) {
  const families = Array.isArray(flowers?.families) ? flowers.families : [];
  const colors = Array.isArray(flowers?.colors) ? flowers.colors : [];
  const byId = /* @__PURE__ */ new Map();
  const byName = /* @__PURE__ */ new Map();
  const recipeByResult = /* @__PURE__ */ new Map();
  for (const color of colors) {
    if (!color || typeof color !== "object") continue;
    const id = normalize(color.id);
    if (id !== "" && !byId.has(id)) byId.set(id, color);
    const name2 = normalize(color.name);
    if (name2 !== "" && !byName.has(name2)) byName.set(name2, color);
  }
  for (const color of colors) {
    const recipe = color?.recipe;
    if (!recipe || !Array.isArray(recipe.parents) || recipe.parents.length !== 2) continue;
    const id = normalize(color.id);
    if (id !== "" && !recipeByResult.has(id)) recipeByResult.set(id, recipe);
  }
  return { families, colors, byId, byName, recipeByResult };
}
function resolveColor(index, colorIdOrName) {
  const key = normalize(colorIdOrName);
  if (key === "") return null;
  return index.byId.get(key) ?? index.byName.get(key) ?? null;
}
function resolveParents(index, recipe) {
  const parents = Array.isArray(recipe?.parents) ? recipe.parents : [];
  if (parents.length !== 2) return null;
  const first = resolveColor(index, parents[0]);
  const second = resolveColor(index, parents[1]);
  if (!first || !second) return null;
  return [first, second];
}
function dedupeSteps(steps) {
  const seen = /* @__PURE__ */ new Set();
  const unique = [];
  for (const step of steps) {
    const key = normalize(step.result?.id);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(step);
  }
  return unique;
}
function collectSteps(color, index, path) {
  if (color.tier === "base") return [];
  const id = normalize(color.id);
  if (id === "" || path.has(id)) return null;
  if (path.size >= MAX_CHAIN_STEPS) return null;
  const recipe = index.recipeByResult.get(id);
  if (!recipe) return null;
  const parents = resolveParents(index, recipe);
  if (!parents) return null;
  path.add(id);
  const left = collectSteps(parents[0], index, path);
  const right = left === null ? null : collectSteps(parents[1], index, path);
  path.delete(id);
  if (left === null || right === null) return null;
  const steps = dedupeSteps([...left, ...right, { parents, result: color }]);
  return steps.length > MAX_CHAIN_STEPS ? null : steps;
}
function chainFor(flowers, colorIdOrName) {
  const index = buildIndex(flowers);
  const target = resolveColor(index, colorIdOrName);
  if (!target) return null;
  if (target.tier === "base") return { color: target, steps: [] };
  const steps = collectSteps(target, index, /* @__PURE__ */ new Set());
  if (!steps) return null;
  return { color: target, steps };
}

// src/client/views/FlowerFamilyView.tsx
var import_jsx_runtime11 = require("react/jsx-runtime");
function chainIds(flowers, colorId) {
  const ids = /* @__PURE__ */ new Set();
  const chain = chainFor(flowers, colorId);
  if (!chain) return ids;
  ids.add(chain.color.id);
  for (const step of chain.steps) {
    ids.add(step.result.id);
    ids.add(step.parents[0].id);
    ids.add(step.parents[1].id);
  }
  return ids;
}
function indexColors(flowers) {
  const colors = Array.isArray(flowers?.colors) ? flowers.colors : [];
  return new Map(colors.map((color) => [color.id, color]));
}
function tierColors(family, byId, tier) {
  const listed = family.tiers?.[tier];
  if (Array.isArray(listed)) {
    return listed.map((id) => byId.get(id)).filter((color) => color !== void 0);
  }
  return [...byId.values()].filter((color) => color.familyId === family.id && color.tier === tier);
}
function FlowerEmpty2(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "pp-flower-empty", "data-flower-empty": props.kind, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "pp-flower-empty-mark", "aria-hidden": "true", children: "\u25C7" }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "pp-flower-empty-title", children: props.title }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "pp-flower-empty-hint", children: props.hint })
  ] });
}
function ParentPill(props) {
  const { color, id } = props;
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "pp-flower-parent", children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      FlowerImg,
      {
        className: "pp-flower-parentimg",
        src: color?.icon,
        fallback: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "pp-flower-parentimg", "aria-hidden": "true", children: initialOf(color?.name ?? id) })
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "pp-flower-parentname", children: color?.name ?? id })
  ] });
}
function ColorCard(props) {
  const { color, byId, activeChain, onPick, onShowTip, onHideTip } = props;
  const parents = Array.isArray(color.recipe?.parents) ? color.recipe.parents : [];
  const isSelf = color.recipe?.self === true || parents.length === 2 && parents[0] === parents[1];
  const isActive = activeChain !== null && activeChain.has(color.id);
  const isDim = activeChain !== null && !isActive;
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
    "button",
    {
      type: "button",
      className: "pp-flower-card",
      "data-flower-color": color.id,
      "data-tier": color.tier,
      "data-flower-self": isSelf ? "true" : void 0,
      "data-active": isActive ? "true" : void 0,
      "data-dim": isDim ? "true" : void 0,
      "data-flower-locations": color.locations ? "true" : void 0,
      onClick: () => onPick(color.id),
      onMouseEnter: onShowTip ? (event) => onShowTip(color, event.currentTarget) : void 0,
      onMouseLeave: onHideTip,
      onFocus: onShowTip ? (event) => onShowTip(color, event.currentTarget) : void 0,
      onBlur: onHideTip,
      children: [
        isSelf ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "pp-flower-tag", children: "\u81EA\u4EA4" }) : null,
        color.condition ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "pp-flower-gate", "data-flower-gate": color.condition.value, children: color.condition.value === "rich" ? "\u4E30\u5BCC" : "\u4E30\u9976" }) : null,
        color.season ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "pp-flower-gate pp-flower-gate-season", children: color.season.value }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "pp-flower-cardimg", children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
          FlowerImg,
          {
            src: color.icon,
            alt: color.name,
            fallback: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "pp-flower-imgfb", "aria-hidden": "true", children: initialOf(color.name) })
          }
        ) }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "pp-flower-cardname", children: color.name }),
        color.tier === "base" ? color.origin ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "pp-flower-origin", children: color.origin }) : null : parents.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "pp-flower-parents", children: parents.map((parentId, index) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(ParentPill, { color: byId.get(parentId), id: parentId }, `${color.id}:${index}`)) }) : null
      ]
    }
  );
}
function FlowerTip({ color, left, top, below }) {
  const locations = color.locations;
  if (!locations) return null;
  const regions = Array.isArray(locations.regions) ? locations.regions : [];
  const islands = Array.isArray(locations.islands) ? locations.islands : [];
  const shown = islands.slice(0, 4);
  const head = regions.length > 0 ? "\u5206\u5E03" : locations.note ?? "\u5206\u5E03";
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
    "div",
    {
      className: "pp-flower-tip",
      role: "tooltip",
      "data-flower-tip": color.id,
      "data-side": below ? "below" : "above",
      style: {
        left,
        top,
        transform: below ? "translate(-50%,0)" : "translate(-50%,-100%)"
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "pp-flower-tip-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("b", { children: color.name }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: head })
        ] }),
        regions.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "pp-flower-tip-regions", children: regions.map((region) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: region }, region)) }) : null,
        color.condition ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "pp-flower-tip-gate", "data-flower-gate": color.condition.value, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("b", { children: color.condition.badge }) }) : null,
        color.season ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "pp-flower-tip-gate pp-flower-tip-season", children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("b", { children: color.season.badge }) }) : null,
        shown.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("ul", { className: "pp-flower-tip-islands", children: [
          shown.map((island) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("li", { children: island.name }, island.name)),
          islands.length > shown.length ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { className: "pp-flower-tip-more", children: [
            "\u7B49 ",
            islands.length,
            " \u5EA7\u661F\u5C7F"
          ] }) : null
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "pp-flower-tip-note", children: locations.note ?? (locations.universal ? "\u6240\u6709\u661F\u5C7F\u901A\u7528\u4EA7\u51FA" : "\u6682\u65E0\u56FA\u5B9A\u4EA7\u5730") })
      ]
    }
  );
}
function FlowerFamilyView({
  flowers,
  familyId,
  onBack,
  onPickFamily
}) {
  const [activeColorId, setActiveColorId] = (0, import_react7.useState)(null);
  const [tip, setTip] = (0, import_react7.useState)(null);
  const rootRef = (0, import_react7.useRef)(null);
  (0, import_react7.useEffect)(() => {
    setActiveColorId(null);
  }, [familyId]);
  const families = Array.isArray(flowers?.families) ? flowers.families : [];
  const byId = indexColors(flowers);
  const family = families.find((entry) => entry.id === familyId) ?? null;
  const activeChain = activeColorId === null ? null : chainIds(flowers, activeColorId);
  const sections = family === null ? [] : TIERS.map((tier) => ({
    tier,
    label: TIER_LABELS[tier] ?? tier,
    cards: tierColors(family, byId, tier)
  })).filter((section) => section.cards.length > 0);
  const colorCount = family === null ? 0 : typeof family.colorCount === "number" && Number.isFinite(family.colorCount) ? family.colorCount : [...byId.values()].filter((color) => color.familyId === family.id).length;
  const pickColor = (colorId) => {
    setActiveColorId((current) => current === colorId ? null : colorId);
  };
  const clearOnBlank = (event) => {
    const target = event.target;
    if (target?.closest?.("[data-flower-color]")) return;
    setActiveColorId(null);
  };
  const showTip = (color, element) => {
    if (!color.locations) return;
    const root = rootRef.current;
    if (!root) return;
    const card = element.getBoundingClientRect();
    const pane = root.getBoundingClientRect();
    const width = 196;
    const left = Math.min(
      Math.max(card.left - pane.left + card.width / 2, 10 + width / 2),
      pane.width - 10 - width / 2
    );
    const below = card.top - pane.top < 178;
    setTip({
      color,
      left,
      top: below ? card.bottom - pane.top + 6 : card.top - pane.top - 6,
      below
    });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "pp-flower-root", ref: rootRef, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(FlowerStyles, {}),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "pp-flower-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "button",
        {
          type: "button",
          className: "pp-flower-back",
          "data-flower-back": "true",
          "aria-label": "\u8FD4\u56DE\u9C9C\u82B1\u653B\u7565",
          onClick: onBack,
          children: "\u2190"
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "pp-flower-heading", children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("h2", { className: "pp-flower-title", children: family?.name ?? "\u9C9C\u82B1\u6742\u4EA4" }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "pp-flower-sub", children: family === null ? "\u82B1\u79CD\u8BE6\u60C5" : `${colorCount} \u8272 \xB7 \u56DB\u6BB5\u9636\u68AF` })
      ] })
    ] }),
    families.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "pp-flower-pills", role: "tablist", "aria-label": "\u82B1\u79CD", children: families.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      "button",
      {
        type: "button",
        className: "pp-flower-pill",
        role: "tab",
        "data-flower-pill": entry.id,
        "aria-selected": entry.id === familyId,
        "data-active": entry.id === familyId ? "true" : void 0,
        onClick: () => {
          setActiveColorId(null);
          onPickFamily(entry.id);
        },
        children: entry.name
      },
      entry.id
    )) }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "pp-flower-scroll", onClick: clearOnBlank, children: family === null ? families.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      FlowerEmpty2,
      {
        kind: "data",
        title: "\u82B1\u5349\u6570\u636E\u8FD8\u6CA1\u51C6\u5907\u597D",
        hint: "\u7B49\u661F\u5E03\u8C37\u5730\u7684\u6863\u6848\u540C\u6B65\u5B8C\u6210\u540E\uFF0C\u518D\u56DE\u6765\u770B\u770B\u82B1\u79CD\u5427\u3002"
      }
    ) : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      FlowerEmpty2,
      {
        kind: "family",
        title: "\u6CA1\u6709\u627E\u5230\u8FD9\u4E2A\u82B1\u79CD",
        hint: "\u56DE\u5230\u653B\u7565\u9996\u9875\uFF0C\u4ECE\u82B1\u79CD\u5217\u8868\u91CD\u65B0\u9009\u62E9\u3002"
      }
    ) : sections.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      FlowerEmpty2,
      {
        kind: "tiers",
        title: "\u8FD9\u4E2A\u82B1\u79CD\u8FD8\u6CA1\u6709\u82B1\u8272\u8D44\u6599",
        hint: "\u914D\u65B9\u4E0E\u82B1\u8272\u4F1A\u968F\u6863\u6848\u66F4\u65B0\uFF0C\u7A0D\u540E\u518D\u6765\u770B\u770B\u3002"
      }
    ) : sections.map((section) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
      "section",
      {
        className: "pp-flower-tier",
        "data-flower-tier": section.tier,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "pp-flower-tier-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "pp-flower-tier-label", children: section.label }),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "pp-flower-tier-count", "data-flower-tier-count": section.cards.length, children: [
              section.cards.length,
              " \u8272"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "pp-flower-grid", children: section.cards.map((color) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            ColorCard,
            {
              color,
              byId,
              activeChain,
              onPick: pickColor,
              onShowTip: showTip,
              onHideTip: () => setTip(null)
            },
            color.id
          )) })
        ]
      },
      section.tier
    )) }),
    tip ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(FlowerTip, { color: tip.color, left: tip.left, top: tip.top, below: tip.below }) : null
  ] });
}

// src/client/views/GuidesHome.tsx
var import_jsx_runtime12 = require("react/jsx-runtime");
function GuidesHome({ onOpenModule }) {
  return /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "pp-flower-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(FlowerStyles, {}),
    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { className: "pp-flower-head", children: /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "pp-flower-heading", children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("h2", { className: "pp-flower-title", children: "\u653B\u7565" }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-sub", children: "\u661F\u5E03\u8C37\u5730\u7684\u624B\u8BB0" })
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "pp-flower-scroll", children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(
        "button",
        {
          type: "button",
          className: "pp-flower-module",
          "data-flower-module": "hybrid",
          onClick: () => onOpenModule("hybrid"),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-icon", "aria-hidden": "true", children: "\u273F" }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "pp-flower-module-main", children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-title", children: "\u9C9C\u82B1\u6742\u4EA4" }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-desc", children: "14 \u4E2A\u82B1\u79CD\u300151 \u6761\u914D\u65B9\uFF0C\u6309\u9636\u68AF\u770B\u8DEF\u7EBF" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-go", "aria-hidden": "true", children: "\u203A" })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(
        "button",
        {
          type: "button",
          className: "pp-flower-module",
          "data-guide-module": "fishing",
          onClick: () => onOpenModule("fishing"),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-icon", "aria-hidden": "true", children: "\u2248" }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "pp-flower-module-main", children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-title", children: "\u9493\u9C7C\u5927\u5E08" }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-desc", children: "\u9493\u70B9\u3001\u6E14\u573A\u4E0E\u6536\u76CA\uFF0C\u4E00\u9875\u8BFB\u5B8C" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-go", "aria-hidden": "true", children: "\u203A" })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(
        "button",
        {
          type: "button",
          className: "pp-flower-module",
          "data-guide-module": "money",
          "data-money-module": "money",
          onClick: () => onOpenModule("money"),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-icon", "aria-hidden": "true", children: "\xA4" }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "pp-flower-module-main", children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-title", children: "\u8D5A\u5927\u94B1" }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-desc", children: "\u788E\u94B1\u600E\u4E48\u6765\u3001\u4ECA\u5929\u5148\u505A\u54EA\u4EF6" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-go", "aria-hidden": "true", children: "\u203A" })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(
        "button",
        {
          type: "button",
          className: "pp-flower-module",
          "data-guide-module": "starsea",
          "data-starsea-module": "starsea",
          onClick: () => onOpenModule("starsea"),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-icon", "aria-hidden": "true", children: "\u2726" }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "pp-flower-module-main", children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-title", children: "\u661F\u6D77\u65C5\u884C" }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-desc", children: "\u767B\u5C9B\u72B6\u6001\u3001\u4E09\u6863\u4EA7\u51FA\u4E0E\u51FA\u884C\u6E05\u5355" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "pp-flower-module-go", "aria-hidden": "true", children: "\u203A" })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { className: "pp-flower-sub", style: { margin: "14px 4px 0", lineHeight: 1.7 }, children: "\u70B9\u5F00\u82B1\u79CD\uFF0C\u6309\u300C\u57FA\u7840\u8272 \u2192 \u84DD\u8272 \u2192 \u7D2B\u8272 \u2192 \u91D1\u8272\u300D\u770B\u6BCF\u4E00\u4EE3\u914D\u65B9\uFF1B\u70B9\u8FDB\u9493\u9C7C\u5927\u5E08\uFF0C\u9493\u70B9\u3001\u6E14\u573A\u4E0E\u6536\u76CA\u90FD\u6536\u5728\u540C\u4E00\u9875\uFF1B\u70B9\u8FDB\u8D5A\u5927\u94B1\uFF0C\u6BCF\u5929\u5148\u505A\u6709\u4E0A\u9650\u7684\uFF0C\u518D\u586B\u96F6\u788E\u65F6\u95F4\uFF1B\u70B9\u8FDB\u661F\u6D77\u65C5\u884C\uFF0C\u5148\u770B\u89C4\u5219\u4E0E\u6E05\u5355\uFF0C\u518D\u6309\u533A\u57DF\u3001\u661F\u5C7F\u548C\u767B\u5C9B\u72B6\u6001\u67E5\u4E09\u6863\u4EA7\u51FA\u3002" })
    ] })
  ] });
}

// src/client/views/MoneyGuide.tsx
var import_react8 = require("react");

// src/client/views/money-styles.tsx
var import_jsx_runtime13 = require("react/jsx-runtime");
function MoneyStyles() {
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("style", { children: MONEY_CSS });
}
var MONEY_CSS = `
.pp-money-root{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;container-type:inline-size;
  color:${C.ink};background:radial-gradient(130% 80% at 8% -8%,${C.paper} 0%,${C.cream} 46%,#F3E4CB 100%);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,system-ui,sans-serif;}
.pp-money-root *,.pp-money-root *::before,.pp-money-root *::after{box-sizing:border-box;}
.pp-money-root::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.55;
  background-image:radial-gradient(rgba(181,119,49,.12) .8px,transparent 1.1px),radial-gradient(rgba(181,119,49,.08) .8px,transparent 1.2px);
  background-size:17px 17px,29px 29px;background-position:3px 5px,11px 19px;}

.pp-money-head{position:relative;z-index:2;flex:none;display:flex;align-items:center;gap:9px;
  padding:14px 14px 11px;overflow:hidden;color:${C.cream};
  background:linear-gradient(135deg,${C.nightSoft} 0%,${C.night} 100%);}
.pp-money-head::after{content:"";position:absolute;right:-42px;top:-64px;width:150px;height:150px;border-radius:50%;
  background:radial-gradient(circle,rgba(245,200,75,.26),transparent 66%);pointer-events:none;}
.pp-money-back{position:relative;z-index:1;flex:none;display:inline-flex;align-items:center;gap:2px;height:30px;
  padding:0 9px;border-radius:10px;border:1px solid rgba(211,188,142,.42);background:rgba(251,243,226,.07);
  color:${C.cream};font-family:inherit;font-size:11px;font-weight:700;line-height:1;white-space:nowrap;cursor:pointer;
  transition:color .14s ease,border-color .14s ease,background .14s ease;}
.pp-money-back:hover{background:rgba(245,200,75,.16);border-color:rgba(245,200,75,.6);}
.pp-money-heading{position:relative;z-index:1;min-width:0;display:flex;flex-direction:column;gap:2px;}
.pp-money-title{margin:0;font-size:17px;font-weight:800;letter-spacing:.1em;line-height:1.2;color:${C.cream};}
.pp-money-sub{font-size:10px;color:rgba(251,243,226,.62);letter-spacing:.04em;line-height:1.45;}
.pp-money-coin{position:relative;z-index:1;flex:none;margin-left:auto;padding:2px 9px;border-radius:99px;
  font-size:9.5px;font-weight:800;letter-spacing:.08em;color:#8A5A18;white-space:nowrap;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.45);
  box-shadow:0 2px 6px rgba(6,12,24,.28);}

.pp-money-anchors{position:relative;z-index:2;flex:none;display:flex;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;
  padding:8px 14px;background:rgba(251,243,226,.96);border-bottom:1px solid rgba(211,188,142,.8);
  scrollbar-width:none;-webkit-overflow-scrolling:touch;}
.pp-money-anchors::-webkit-scrollbar{display:none;}
.pp-money-anchor{flex:none;padding:4px 12px;border-radius:99px;cursor:pointer;font-family:inherit;font-size:11px;
  font-weight:600;color:${C.inkSoft};background:rgba(255,253,246,.85);border:1px solid rgba(211,188,142,.85);
  transition:background .14s ease,color .14s ease,border-color .14s ease,box-shadow .14s ease;}
.pp-money-anchor:hover{color:${C.ink};border-color:${C.gold};}
.pp-money-anchor[data-active="true"]{color:${C.ink};font-weight:800;border-color:${C.goldDeep};
  background:linear-gradient(180deg,#FFE9A8,${C.gold});box-shadow:0 2px 6px rgba(122,101,80,.16);}

.pp-money-scroll{position:relative;z-index:1;flex:1;overflow-y:auto;overflow-x:hidden;padding:12px 14px 22px;
  scroll-behavior:smooth;}
.pp-money-scroll::-webkit-scrollbar{width:6px;}
.pp-money-scroll::-webkit-scrollbar-thumb{background:rgba(181,119,49,.28);border-radius:99px;}
.pp-money-scroll::-webkit-scrollbar-track{background:transparent;}
.pp-money-scroll-center{display:flex;flex-direction:column;justify-content:center;}

.pp-money-section{padding:2px 0 6px;scroll-margin-top:2px;}
.pp-money-section + .pp-money-section{margin-top:16px;padding-top:14px;border-top:1px dashed rgba(181,119,49,.28);}
.pp-money-section-head{display:flex;align-items:baseline;gap:8px;margin:0 2px 10px;min-width:0;}
.pp-money-kicker{flex:none;font-size:9.5px;font-weight:800;letter-spacing:.14em;color:${C.brown};
  font-variant-numeric:tabular-nums;}
.pp-money-section-title{margin:0;font-size:15px;font-weight:800;letter-spacing:.06em;color:${C.ink};}
.pp-money-section-note{margin-left:auto;min-width:0;font-size:9.5px;color:${C.inkSoft};text-align:right;
  line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}

.pp-money-note{margin:9px 2px 0;font-size:9.5px;line-height:1.65;color:${C.inkSoft};word-break:break-word;}

/* 01 \u6BCF\u65E5\u987A\u5E8F ---------------------------------------------------------- */
.pp-money-steps{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;}
.pp-money-step{position:relative;display:grid;grid-template-columns:22px minmax(0,1fr);
  grid-template-areas:"num title" "num text";gap:1px 7px;align-items:start;padding:10px;border-radius:14px;
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 4px 12px rgba(122,101,80,.07),inset 0 1px 0 #fff;}
.pp-money-step-num{grid-area:num;width:22px;height:22px;display:grid;place-items:center;border-radius:8px;
  font-size:10px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.4);}
.pp-money-step-title{grid-area:title;min-width:0;font-size:11px;font-weight:800;line-height:1.45;color:${C.ink};
  letter-spacing:.02em;word-break:break-word;}
.pp-money-step-text{grid-area:text;min-width:0;font-size:10px;line-height:1.55;color:${C.inkSoft};word-break:break-word;}

.pp-money-oneoff{margin-top:10px;padding:11px 12px;border-radius:15px;
  background:linear-gradient(180deg,#FFF9E6 0%,${C.cream} 100%);
  border:1px dashed rgba(181,119,49,.5);box-shadow:0 4px 12px rgba(122,101,80,.05);}
.pp-money-oneoff-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 8px;margin-bottom:4px;}
.pp-money-oneoff-name{font-size:11px;font-weight:800;letter-spacing:.06em;color:${C.ink};}
.pp-money-oneoff-cap{padding:1px 7px;border-radius:99px;font-size:9px;font-weight:700;color:#8A5A18;
  background:rgba(245,200,75,.18);border:1px solid rgba(181,119,49,.32);}
.pp-money-oneoff-list{display:flex;flex-direction:column;}
.pp-money-oneoff-item{display:flex;align-items:flex-start;gap:8px;padding:7px 0;}
.pp-money-oneoff-item + .pp-money-oneoff-item{border-top:1px dashed rgba(211,188,142,.75);}
.pp-money-oneoff-badge{flex:none;margin-top:1px;padding:1px 7px;border-radius:99px;white-space:nowrap;
  font-size:8.5px;font-weight:800;line-height:1.65;letter-spacing:.02em;color:#8A5A18;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.45);}
.pp-money-oneoff-main{min-width:0;display:flex;flex-direction:column;gap:1px;}
.pp-money-oneoff-title{font-size:10.5px;font-weight:700;line-height:1.45;color:${C.ink};word-break:break-word;}
.pp-money-oneoff-text{font-size:10px;line-height:1.55;color:${C.inkSoft};word-break:break-word;}

/* 02 \u6BCF\u65E5\u5FC5\u505A ---------------------------------------------------------- */
.pp-money-dailies{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
.pp-money-daily{padding:11px;border-radius:15px;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 4px 12px rgba(122,101,80,.07),inset 0 1px 0 #fff;}
.pp-money-daily-title{display:flex;align-items:center;gap:5px;margin:0 0 4px;font-size:12px;font-weight:800;
  letter-spacing:.03em;color:${C.ink};}
.pp-money-daily-title::before{content:"";flex:none;width:5px;height:5px;transform:rotate(45deg);border-radius:1px;
  background:linear-gradient(140deg,${C.gold},${C.brown});}
.pp-money-daily-text{margin:0 0 7px;font-size:10px;line-height:1.6;color:${C.inkSoft};word-break:break-word;}
.pp-money-points{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px;}
.pp-money-points li{position:relative;padding-left:11px;font-size:10.5px;line-height:1.55;color:${C.ink};
  word-break:break-word;}
.pp-money-points li::before{content:"";position:absolute;left:1px;top:6px;width:4px;height:4px;border-radius:50%;
  background:${C.brown};opacity:.65;}

/* 03 \u53EF\u5FAA\u73AF\u5237 ---------------------------------------------------------- */
.pp-money-loops{display:flex;flex-direction:column;padding:2px 11px;border-radius:15px;
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 4px 12px rgba(122,101,80,.07),inset 0 1px 0 #fff;}
.pp-money-loop{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:4px 10px;align-items:center;
  padding:8px 0;}
.pp-money-loop + .pp-money-loop{border-top:1px dashed rgba(211,188,142,.7);}
.pp-money-loop-main{min-width:0;display:flex;flex-direction:column;gap:1px;}
.pp-money-loop-title{font-size:11.5px;font-weight:700;letter-spacing:.02em;color:${C.ink};}
.pp-money-loop-text{font-size:10px;line-height:1.55;color:${C.inkSoft};word-break:break-word;}
.pp-money-loop-hint{justify-self:end;padding:2px 7px;border-radius:8px;white-space:nowrap;
  font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:9px;font-weight:700;line-height:1.6;
  color:#2C5C74;font-variant-numeric:tabular-nums;
  background:rgba(143,211,232,.16);border:1px solid rgba(143,211,232,.5);}

/* 04 \u957F\u7EBF -------------------------------------------------------------- */
.pp-money-longs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
.pp-money-long{padding:11px;border-radius:15px;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 4px 12px rgba(122,101,80,.07),inset 0 1px 0 #fff;}
.pp-money-long-title{margin:0 0 4px;font-size:11.5px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-money-long-text{margin:0;font-size:10px;line-height:1.55;color:${C.inkSoft};word-break:break-word;}
.pp-money-tiers{display:flex;flex-wrap:wrap;gap:4px;margin-top:7px;}
.pp-money-tier{padding:1px 7px;border-radius:99px;font-size:8.5px;font-weight:700;line-height:1.7;
  letter-spacing:.01em;color:#8A5A18;font-variant-numeric:tabular-nums;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.4);}

.pp-money-goals{margin-top:10px;padding:12px;border-radius:16px;
  background:linear-gradient(180deg,#FFF9E6 0%,${C.cream} 100%);
  border:1px solid rgba(245,200,75,.72);box-shadow:0 5px 14px rgba(122,101,80,.08),inset 0 1px 0 #fff;}
.pp-money-goals-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 8px;margin-bottom:8px;}
.pp-money-subhead{margin:0;font-size:11.5px;font-weight:800;letter-spacing:.06em;color:${C.ink};}
.pp-money-goals-cap{margin-left:auto;font-size:9px;color:${C.inkSoft};}
.pp-money-goals-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:10px;}
.pp-money-goal-list,.pp-money-keeps{min-width:0;}
.pp-money-minihead{margin:0 0 4px;font-size:9.5px;font-weight:800;letter-spacing:.08em;color:${C.brown};}
.pp-money-goal{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:1px 8px;align-items:baseline;
  padding:6px 0;}
.pp-money-goal + .pp-money-goal{border-top:1px dashed rgba(211,188,142,.75);}
.pp-money-goal-name{min-width:0;font-size:11px;font-weight:700;color:${C.ink};overflow-wrap:anywhere;}
.pp-money-goal-cost{font-size:12.5px;font-weight:800;line-height:1.2;color:#8A5A18;text-align:right;
  white-space:nowrap;font-variant-numeric:tabular-nums;}
.pp-money-goal-cost small{margin-left:1px;font-size:8.5px;font-weight:600;color:${C.inkSoft};}
.pp-money-goal-req{grid-column:1 / -1;font-size:9.5px;line-height:1.45;color:${C.inkSoft};overflow-wrap:anywhere;}
.pp-money-keep-list{display:flex;flex-direction:column;gap:5px;}
.pp-money-keep{display:flex;flex-direction:column;gap:0;padding:4px 7px;border-radius:9px;
  background:rgba(143,211,232,.12);border:1px solid rgba(143,211,232,.4);}
.pp-money-keep-name{font-size:10px;font-weight:800;line-height:1.4;color:${C.ink};overflow-wrap:anywhere;}
.pp-money-keep-note{font-size:8.5px;font-style:normal;font-weight:600;line-height:1.4;color:#2C5C74;
  overflow-wrap:anywhere;}

/* 05 \u6536\u76CA\u6807\u5C3A ---------------------------------------------------------- */
.pp-money-rulers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
.pp-money-ruler{padding:10px 11px;border-radius:14px;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 4px 12px rgba(122,101,80,.07),inset 0 1px 0 #fff;}
.pp-money-ruler-title{margin:0 0 5px;font-size:11px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-money-ruler-rows{display:flex;flex-direction:column;gap:3px;}
.pp-money-ruler-row{display:flex;align-items:baseline;gap:5px;}
.pp-money-ruler-name{flex:none;max-width:70%;font-size:10.5px;line-height:1.45;color:${C.ink};
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.pp-money-ruler-dots{flex:1;min-width:6px;transform:translateY(-3px);
  border-bottom:1px dotted rgba(181,119,49,.45);}
.pp-money-ruler-price{flex:none;font-size:10.5px;font-weight:800;line-height:1.4;color:#8A5A18;
  white-space:nowrap;font-variant-numeric:tabular-nums;}
.pp-money-ruler-price small{margin-left:1px;font-size:8px;font-weight:600;color:${C.inkSoft};}
.pp-money-ruler .pp-money-note{margin:6px 0 0;font-size:9px;}
.pp-money-ruler-foot{margin-top:9px;padding:6px 9px;border-radius:10px;
  background:rgba(143,211,232,.12);border:1px dashed rgba(143,211,232,.5);
  font-size:9.5px;line-height:1.6;color:#2C5C74;word-break:break-word;}

/* \u9875\u811A ----------------------------------------------------------------- */
.pp-money-foot{margin-top:16px;padding-top:12px;border-top:1px dashed rgba(181,119,49,.35);}
.pp-money-sources{display:flex;flex-direction:column;gap:6px;margin-top:8px;}
.pp-money-source{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border-radius:9px;text-decoration:none;
  background:rgba(245,200,75,.10);border:1px solid rgba(211,188,142,.7);
  transition:background .14s ease,border-color .14s ease;}
.pp-money-source:hover{background:rgba(245,200,75,.18);border-color:${C.gold};}
.pp-money-source-name{font-size:10.5px;font-weight:700;color:${C.ink};}
.pp-money-foot-note{margin:10px 0 0;text-align:center;font-size:9.5px;letter-spacing:.04em;color:${C.inkSoft};}

/* \u7A7A\u6001 ----------------------------------------------------------------- */
.pp-money-empty{padding:44px 16px;text-align:center;color:${C.inkSoft};}
.pp-money-empty-mark{width:42px;height:42px;margin:0 auto 10px;border-radius:50%;display:grid;place-items:center;
  font-size:18px;color:${C.brown};background:rgba(245,200,75,.18);border:1px dashed rgba(181,119,49,.5);}
.pp-money-empty-title{margin:0;font-size:13px;font-weight:800;color:${C.ink};}
.pp-money-empty-hint{margin:6px 0 0;font-size:11px;line-height:1.65;color:${C.inkSoft};}
.pp-money-empty-action{margin-top:12px;padding:7px 16px;border-radius:99px;cursor:pointer;font-family:inherit;
  font-size:11px;font-weight:800;color:${C.ink};background:linear-gradient(180deg,#FFE9A8,${C.gold});
  border:1px solid rgba(181,119,49,.45);}

.pp-money-root button:focus-visible{outline:2px solid rgba(245,200,75,.9);outline-offset:2px;}

/* \u4FA7\u680F\u53EF\u80FD\u5F88\u7A84\uFF08\u7EA6 360px\uFF09\u3001\u800C\u6D4F\u89C8\u5668\u7A97\u53E3\u5F88\u5BBD\uFF0C\u89C6\u53E3\u5A92\u4F53\u67E5\u8BE2\u4E0D\u4F1A\u89E6\u53D1\uFF1B
   \u8FD9\u91CC\u7528\u5BB9\u5668\u67E5\u8BE2\u6309\u9762\u677F\u81EA\u8EAB\u5BBD\u5EA6\u6536\u6210\u5355\u5217\u3002 */
@container (max-width: 380px){
  .pp-money-steps,.pp-money-dailies,.pp-money-longs,.pp-money-rulers,.pp-money-goals-grid{grid-template-columns:1fr;}
  .pp-money-loop{grid-template-columns:1fr;align-items:start;}
  .pp-money-scroll{padding:10px 12px 20px;}
}

@media (max-width:520px){
  .pp-money-steps{grid-template-columns:1fr;}
  .pp-money-dailies{grid-template-columns:1fr;}
  .pp-money-longs{grid-template-columns:1fr;}
  .pp-money-rulers{grid-template-columns:1fr;}
  .pp-money-goals-grid{grid-template-columns:1fr;}
}

@media (max-width:340px){
  .pp-money-head{padding:12px 12px 10px;}
  .pp-money-anchors{padding:7px 12px;}
  .pp-money-scroll{padding:10px 12px 20px;}
  .pp-money-daily{padding:10px;}
  .pp-money-long{padding:10px;}
  .pp-money-ruler{padding:9px 10px;}
  .pp-money-goals{padding:10px;}
  .pp-money-loop{grid-template-columns:1fr;align-items:start;}
  .pp-money-loop-hint{justify-self:start;}
  .pp-money-section-note{display:none;}
  .pp-money-goals-cap{display:none;}
}

@media (prefers-reduced-motion: reduce){
  .pp-money-scroll{scroll-behavior:auto;}
  .pp-money-anchor,.pp-money-back,.pp-money-source,.pp-money-empty-action{transition:none;}
}
`;

// src/client/views/MoneyGuide.tsx
var import_jsx_runtime14 = require("react/jsx-runtime");
var MONEY_SECTIONS = [
  { id: "order", label: "\u6BCF\u65E5\u987A\u5E8F" },
  { id: "daily", label: "\u6BCF\u65E5\u5FC5\u505A" },
  { id: "loop", label: "\u53EF\u5FAA\u73AF\u5237" },
  { id: "long", label: "\u957F\u7EBF" },
  { id: "ruler", label: "\u6536\u76CA\u6807\u5C3A" }
];
var INITIAL_MONEY_SPY = { active: "order", jumping: null };
function reduceMoneySpy(state2, action) {
  if (action.type === "activate") return { active: action.id, jumping: action.id };
  if (action.type === "settle") {
    return state2.jumping === null ? state2 : { active: state2.jumping, jumping: null };
  }
  if (state2.jumping !== null) return state2;
  return state2.active === action.id ? state2 : { active: action.id, jumping: null };
}
function isMoneySectionId(value) {
  return MONEY_SECTIONS.some((section) => section.id === value);
}
function findMoneySection(root, id) {
  if (root === null || root === void 0) return null;
  return root.querySelector(`[data-money-section="${id}"]`);
}
function shouldReduceMotion2() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches === true;
  } catch {
    return false;
  }
}
function preferredScrollBehavior2() {
  return shouldReduceMotion2() ? "auto" : "smooth";
}
function formatMoney(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return String(value);
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
function asList2(value) {
  return Array.isArray(value) ? value : [];
}
function MoneyBackButton({ onBack }) {
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    "button",
    {
      type: "button",
      className: "pp-money-back",
      "data-money-back": "true",
      "aria-label": "\u8FD4\u56DE\u653B\u7565",
      onClick: onBack,
      children: "\u2039 \u653B\u7565"
    }
  );
}
function MoneyHead({ onBack }) {
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-head", "data-money-head": "true", children: [
    onBack ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MoneyBackButton, { onBack }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-heading", children: [
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h2", { className: "pp-money-title", children: "\u8D5A\u5927\u94B1" }),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-sub", children: "\u5148\u505A\u6BCF\u5929\u6709\u4E0A\u9650\u7684\uFF0C\u518D\u586B\u6EE1\u96F6\u788E\u65F6\u95F4\u3002" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-coin", children: "\u788E\u94B1" })
  ] });
}
function MoneySection(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
    "section",
    {
      className: "pp-money-section",
      id: `pp-money-${props.id}`,
      "data-money-section": props.id,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-section-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-kicker", children: props.index }),
          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h3", { className: "pp-money-section-title", children: props.title }),
          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-section-note", children: props.note })
        ] }),
        props.children
      ]
    }
  );
}
function EmptyNote({ children }) {
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "pp-money-note", children });
}
function OrderSection(props) {
  const steps = asList2(props.order);
  const oneOff = asList2(props.oneOff);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(MoneySection, { id: "order", index: "01", title: "\u6BCF\u65E5\u987A\u5E8F", note: "\u6709\u4E0A\u9650\u7684\u5148\u505A", children: [
    steps.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(EmptyNote, { children: "\u6BCF\u65E5\u987A\u5E8F\u8FD8\u6CA1\u6574\u7406\u597D\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("ol", { className: "pp-money-steps", children: steps.map((step, index) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("li", { className: "pp-money-step", "data-money-step": index + 1, children: [
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-step-num", "aria-hidden": "true", children: index + 1 }),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-step-title", children: step.title }),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-step-text", children: step.text })
    ] }, `${index}:${step.title}`)) }),
    /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-oneoff", "data-money-section": "oneOff", children: [
      /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-oneoff-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-oneoff-name", children: "\u5F00\u5C40\u4E00\u6B21\u6027" }),
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-oneoff-cap", children: "\u5356\u6EE1 3 \u6B21\u5373\u6B62 \xB7 \u4E0D\u662F\u6BCF\u65E5\u4EFB\u52A1" })
      ] }),
      oneOff.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(EmptyNote, { children: "\u5F00\u5C40\u4E00\u6B21\u6027\u6536\u76CA\u8FD8\u6CA1\u6574\u7406\u597D\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "pp-money-oneoff-list", children: oneOff.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
        "article",
        {
          className: "pp-money-oneoff-item",
          "data-money-oneoff": "true",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-oneoff-badge", children: item.badge }),
            /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-oneoff-main", children: [
              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-oneoff-title", children: item.title }),
              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-oneoff-text", children: item.text })
            ] })
          ]
        },
        `${index}:${item.title}`
      )) })
    ] })
  ] });
}
function DailySection({ daily }) {
  const list = asList2(daily);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MoneySection, { id: "daily", index: "02", title: "\u6BCF\u65E5\u5FC5\u505A", note: "\u6BCF\u5929\u91CD\u7F6E", children: list.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(EmptyNote, { children: "\u6BCF\u65E5\u5FC5\u505A\u8FD8\u6CA1\u6574\u7406\u597D\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "pp-money-dailies", children: list.map((card) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("article", { className: "pp-money-daily", "data-money-daily": card.id, children: [
    /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h4", { className: "pp-money-daily-title", children: card.title }),
    /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "pp-money-daily-text", children: card.text }),
    /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("ul", { className: "pp-money-points", children: asList2(card.points).map((point) => /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("li", { children: point }, point)) })
  ] }, card.id)) }) });
}
function LoopSection({ loop }) {
  const list = asList2(loop);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MoneySection, { id: "loop", index: "03", title: "\u53EF\u5FAA\u73AF\u5237", note: "\u968F\u65F6\u80FD\u505C", children: list.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(EmptyNote, { children: "\u53EF\u5FAA\u73AF\u5237\u7684\u9879\u76EE\u8FD8\u6CA1\u6574\u7406\u597D\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "pp-money-loops", children: list.map((row2) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-loop", "data-money-loop": row2.id, children: [
    /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-loop-main", children: [
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-loop-title", children: row2.title }),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-loop-text", children: row2.text })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-loop-hint", children: row2.hint })
  ] }, row2.id)) }) });
}
function LongSection(props) {
  const list = asList2(props.long);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(MoneySection, { id: "long", index: "04", title: "\u957F\u7EBF", note: "\u6162\u6162\u53D8\u5BCC", children: [
    list.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(EmptyNote, { children: "\u957F\u7EBF\u9879\u76EE\u8FD8\u6CA1\u6574\u7406\u597D\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "pp-money-longs", children: list.map((card) => {
      const tiers = asList2(card.tiers);
      return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("article", { className: "pp-money-long", "data-money-long": card.id, children: [
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h4", { className: "pp-money-long-title", children: card.title }),
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "pp-money-long-text", children: card.text }),
        tiers.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "pp-money-tiers", children: tiers.map((tier) => /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-tier", children: tier }, tier)) }) : null
      ] }, card.id);
    }) }),
    /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-goals", "data-money-section": "goals", children: [
      /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-goals-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h4", { className: "pp-money-subhead", children: "\u76EE\u6807\u4E0E\u522B\u5356" }),
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-goals-cap", children: "\u5148\u6512\u76EE\u6807\uFF0C\u518D\u51B3\u5B9A\u5356\u4EC0\u4E48" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-goals-grid", children: [
        /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-goal-list", children: [
          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h5", { className: "pp-money-minihead", children: "\u623F\u5C4B\u76EE\u6807" }),
          asList2(props.goals).length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(EmptyNote, { children: "\u623F\u5C4B\u76EE\u6807\u8FD8\u6CA1\u6574\u7406\u597D\u3002" }) : asList2(props.goals).map((goal, index) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-goal", "data-money-goal": index + 1, children: [
            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-goal-name", children: goal.name }),
            /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("span", { className: "pp-money-goal-cost", children: [
              formatMoney(goal.cost),
              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("small", { children: "\u788E\u94B1" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-goal-req", children: goal.requirement })
          ] }, `${goal.name}:${goal.cost}`))
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-keeps", children: [
          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h5", { className: "pp-money-minihead", children: "\u8FD9\u4E9B\u5148\u522B\u5356" }),
          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "pp-money-keep-list", children: asList2(props.keep).map((item) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("span", { className: "pp-money-keep", "data-money-keep": item.name, children: [
            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("b", { className: "pp-money-keep-name", children: item.name }),
            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("i", { className: "pp-money-keep-note", children: item.note })
          ] }, item.name)) })
        ] })
      ] })
    ] })
  ] });
}
function RulerSection({ ruler }) {
  const list = asList2(ruler);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(MoneySection, { id: "ruler", index: "05", title: "\u6536\u76CA\u6807\u5C3A", note: "\u57FA\u7840\u4EF7 \xB7 \u793E\u533A\u6574\u7406", children: [
    list.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(EmptyNote, { children: "\u6536\u76CA\u6807\u5C3A\u8FD8\u6CA1\u6574\u7406\u597D\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "pp-money-rulers", children: list.map((group) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("article", { className: "pp-money-ruler", "data-money-ruler": group.group, children: [
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h4", { className: "pp-money-ruler-title", children: group.group }),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "pp-money-ruler-rows", children: asList2(group.items).map((item) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-ruler-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-ruler-name", children: item.name }),
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-ruler-dots", "aria-hidden": "true" }),
        /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("span", { className: "pp-money-ruler-price", children: [
          item.price,
          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("small", { children: "\u788E\u94B1" })
        ] })
      ] }, `${group.group}:${item.name}`)) }),
      group.note ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "pp-money-note", children: group.note }) : null
    ] }, group.group)) }),
    /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "pp-money-ruler-foot", children: "\u5177\u4F53\u7269\u54C1\u4EF7\u683C\u53BB\u56FE\u9274\u67E5\uFF1B2 \u661F\u7EA6 +10%\u30013 \u661F\u7EA6 +30%" })
  ] });
}
function SourcesFooter2(props) {
  const list = asList2(props.sources);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("footer", { className: "pp-money-foot", children: [
    props.note ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "pp-money-note", children: props.note }) : null,
    list.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "pp-money-sources", children: list.map((source) => /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      "a",
      {
        className: "pp-money-source",
        href: source.url,
        target: "_blank",
        rel: "noopener noreferrer",
        children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "pp-money-source-name", children: source.label })
      },
      `${source.label}:${source.url}`
    )) }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "pp-money-foot-note", children: "\u6570\u636E\u4E3A\u793E\u533A\u6574\u7406\uFF0C\u7248\u672C\u53EF\u80FD\u53D8\u5316" })
  ] });
}
function MoneyGuide({ money, onBack }) {
  const [spy, dispatch] = (0, import_react8.useReducer)(reduceMoneySpy, INITIAL_MONEY_SPY);
  const active = spy.active;
  const spyRef = (0, import_react8.useRef)(INITIAL_MONEY_SPY);
  const scrollRef = (0, import_react8.useRef)(null);
  const navRef = (0, import_react8.useRef)(null);
  (0, import_react8.useEffect)(() => {
    const nav = navRef.current;
    if (!nav) return;
    const item = nav.querySelector('[data-active="true"]');
    if (!item) return;
    const left = item.offsetLeft - Math.max(0, (nav.clientWidth - item.clientWidth) / 2);
    nav.scrollTo({ left: Math.max(0, left), behavior: preferredScrollBehavior2() });
  }, [active]);
  const timerRef = (0, import_react8.useRef)(null);
  const stopJumpRef = (0, import_react8.useRef)(null);
  const apply2 = (action) => {
    const next = reduceMoneySpy(spyRef.current, action);
    if (next === spyRef.current) return;
    spyRef.current = next;
    dispatch(action);
  };
  (0, import_react8.useEffect)(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const update = () => {
      if (spyRef.current.jumping !== null) return;
      const sections = Array.from(scroller.querySelectorAll("[data-money-section]")).filter((section) => isMoneySectionId(section.dataset.moneySection));
      if (sections.length === 0) return;
      const canScroll = scroller.scrollHeight > scroller.clientHeight + 4;
      if (canScroll && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) {
        apply2({ type: "scroll", id: "ruler" });
        return;
      }
      const line = scroller.getBoundingClientRect().top + 28;
      let next = sections[0].dataset.moneySection;
      for (const section of sections) {
        if (section.getBoundingClientRect().top > line) break;
        next = section.dataset.moneySection;
      }
      apply2({ type: "scroll", id: next });
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    return () => scroller.removeEventListener("scroll", update);
  }, [money]);
  const endJump = () => {
    if (spyRef.current.jumping === null) return;
    stopJumpRef.current?.();
    stopJumpRef.current = null;
    apply2({ type: "settle" });
  };
  const armJumpTimer = (ms) => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(endJump, ms);
  };
  const jump = (id) => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const target = findMoneySection(scroller, id);
    if (!target) return;
    stopJumpRef.current?.();
    stopJumpRef.current = null;
    apply2({ type: "activate", id });
    const onJumpScroll = () => {
      armJumpTimer(140);
    };
    const onScrollEnd = () => {
      endJump();
    };
    scroller.addEventListener("scroll", onJumpScroll, { passive: true });
    scroller.addEventListener("scrollend", onScrollEnd);
    stopJumpRef.current = () => {
      scroller.removeEventListener("scroll", onJumpScroll);
      scroller.removeEventListener("scrollend", onScrollEnd);
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
    target.scrollIntoView({ behavior: preferredScrollBehavior2(), block: "start" });
    armJumpTimer(260);
  };
  (0, import_react8.useEffect)(() => () => {
    stopJumpRef.current?.();
    stopJumpRef.current = null;
  }, []);
  if (money === null || money === void 0) {
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-root", "data-money-root": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MoneyStyles, {}),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MoneyHead, { onBack }),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "pp-money-scroll pp-money-scroll-center", children: /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-empty", "data-money-empty": "data", children: [
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "pp-money-empty-mark", "aria-hidden": "true", children: "\u25C7" }),
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "pp-money-empty-title", children: "\u653B\u7565\u6570\u636E\u6682\u65F6\u4E0D\u53EF\u7528" }),
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "pp-money-empty-hint", children: "\u8D5A\u5927\u94B1\u7684\u793E\u533A\u6574\u7406\u8FD8\u6CA1\u540C\u6B65\u5B8C\u6210\uFF0C\u7A0D\u540E\u518D\u56DE\u6765\u770B\u770B\u3002" }),
        onBack ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("button", { type: "button", className: "pp-money-empty-action", onClick: onBack, children: "\u8FD4\u56DE\u653B\u7565" }) : null
      ] }) })
    ] });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-root", "data-money-root": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MoneyStyles, {}),
    /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MoneyHead, { onBack }),
    /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("nav", { className: "pp-money-anchors", "aria-label": "\u8D5A\u5927\u94B1\u653B\u7565\u5206\u533A", ref: navRef, children: MONEY_SECTIONS.map((section) => /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      "button",
      {
        type: "button",
        className: "pp-money-anchor",
        "data-money-anchor": section.id,
        "data-active": active === section.id ? "true" : void 0,
        "aria-current": active === section.id ? "true" : void 0,
        onClick: () => jump(section.id),
        children: section.label
      },
      section.id
    )) }),
    /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "pp-money-scroll", ref: scrollRef, children: [
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(OrderSection, { order: money.order, oneOff: money.oneOff }),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(DailySection, { daily: money.daily }),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(LoopSection, { loop: money.loop }),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(LongSection, { long: money.long, goals: money.goals, keep: money.keep }),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(RulerSection, { ruler: money.ruler }),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(SourcesFooter2, { sources: money.sources, note: money.note })
    ] })
  ] });
}

// src/client/views/StarseaGuide.tsx
var import_react9 = require("react");

// src/shared/starsea-query.js
var CATEGORY_ORDER = Object.freeze([
  "\u6811",
  "\u82B1",
  "\u679C\u5B9E\u4E0E\u4F5C\u7269",
  "\u77FF\u77F3\u4E0E\u6750\u6599",
  "\u9C7C",
  "\u6606\u866B",
  "\u8D76\u6D77\u7269",
  "\u5176\u4ED6"
]);
var STATE_IDS = Object.freeze(["normal", "rich", "bounty"]);
var STATE_LABELS = Object.freeze({
  normal: "\u666E\u901A",
  rich: "\u4E30\u5BCC",
  bounty: "\u4E30\u9976"
});
var STATE_ALIASES = /* @__PURE__ */ new Map([
  ["normal", "normal"],
  ["rich", "rich"],
  ["bounty", "bounty"],
  ["\u666E\u901A", "normal"],
  ["\u4E30\u5BCC", "rich"],
  ["\u4E30\u9976", "bounty"],
  ["\u7269\u4EA7\u4E30\u5BCC\u4E4B\u5C7F", "rich"],
  ["\u7269\u4EA7\u4E30\u9976\u4E4B\u5C7F", "bounty"]
]);
function normalize2(value) {
  return typeof value === "string" ? value.trim() : "";
}
function isObject(value) {
  return value !== null && typeof value === "object";
}
function zonesOf(snapshot) {
  return Array.isArray(snapshot?.zones) ? snapshot.zones : [];
}
function firstIslandOf(zone) {
  if (!isObject(zone)) return null;
  const islands = Array.isArray(zone.islands) ? zone.islands : [];
  for (const island of islands) {
    if (isObject(island) && normalize2(island.id) !== "") return island;
  }
  return null;
}
function normalizeState(snapshot, value) {
  const key = normalize2(value);
  if (key === "") return null;
  const lower = key.toLowerCase();
  if (STATE_IDS.includes(lower)) return (
    /** @type {StateId} */
    lower
  );
  if (isObject(snapshot?.states)) {
    for (const stateId of STATE_IDS) {
      const state2 = snapshot.states[stateId];
      if (!isObject(state2)) continue;
      if (normalize2(state2.label) === key || normalize2(state2.fullLabel) === key) {
        return (
          /** @type {StateId} */
          stateId
        );
      }
    }
  }
  const alias = STATE_ALIASES.get(key);
  return alias ? (
    /** @type {StateId} */
    alias
  ) : null;
}
function normalizeStateEntry(rawState, stateId) {
  if (!isObject(rawState)) return { label: STATE_LABELS[stateId], mechanism: [] };
  const label = normalize2(rawState.label);
  const mechanism = Array.isArray(rawState.mechanism) ? rawState.mechanism : [];
  if (label !== "" && mechanism === rawState.mechanism) return rawState;
  return {
    ...rawState,
    label: label !== "" ? rawState.label : STATE_LABELS[stateId],
    mechanism
  };
}
function findZone(snapshot, input) {
  const key = normalize2(input);
  if (key === "") return null;
  const keyLower = key.toLowerCase();
  for (const zone of zonesOf(snapshot)) {
    if (!isObject(zone)) continue;
    if (normalize2(zone.id) === key) return zone;
    const code = normalize2(zone.code);
    if (code !== "" && code.toLowerCase() === keyLower) return zone;
    if (normalize2(zone.name) === key) return zone;
  }
  return null;
}
function findIsland(snapshot, input, options = {}) {
  const key = normalize2(input);
  if (key === "") return null;
  const zoneKey = normalize2(isObject(options) ? options.zoneId : void 0);
  let zones = zonesOf(snapshot);
  if (zoneKey !== "") {
    const zone = findZone(snapshot, zoneKey);
    if (!zone) return null;
    zones = [zone];
  }
  const matches = [];
  for (const zone of zones) {
    if (!isObject(zone)) continue;
    const islands = Array.isArray(zone.islands) ? zone.islands : [];
    for (const island of islands) {
      if (!isObject(island)) continue;
      if (normalize2(island.id) === key || normalize2(island.name) === key) {
        matches.push({ zone, island });
      }
    }
  }
  if (matches.length === 0) return null;
  if (matches.length === 1) return { zone: matches[0].zone, island: matches[0].island };
  return {
    candidates: matches.map(({ zone, island }) => ({
      zoneId: normalize2(zone.id),
      zoneName: normalize2(zone.name) || normalize2(zone.id),
      islandId: normalize2(island.id),
      islandName: normalize2(island.name) || normalize2(island.id)
    }))
  };
}
function defaultSelection(snapshot) {
  for (const zone of zonesOf(snapshot)) {
    if (!isObject(zone)) continue;
    const zoneId = normalize2(zone.id);
    if (zoneId === "") continue;
    const island = firstIslandOf(zone);
    if (!island) continue;
    return { zoneId, islandId: normalize2(island.id), stateId: "normal" };
  }
  return null;
}
function resolveIslandInZone(snapshot, zone, input) {
  const key = normalize2(input);
  if (key === "" || !isObject(zone)) return null;
  const zoneRef = normalize2(zone.id) || normalize2(zone.code) || normalize2(zone.name);
  const found = findIsland(snapshot, key, { zoneId: zoneRef });
  return found && "island" in found ? found.island : null;
}
function nextSelection(snapshot, selection, patch) {
  const current = isObject(selection) ? selection : {};
  const change = isObject(patch) ? patch : {};
  if (zonesOf(snapshot).length === 0) return null;
  let zone = findZone(snapshot, current.zoneId);
  if (!zone) {
    const fallback = defaultSelection(snapshot);
    if (!fallback) return null;
    zone = findZone(snapshot, fallback.zoneId);
    if (!zone) return null;
  }
  let island = resolveIslandInZone(snapshot, zone, current.islandId) ?? firstIslandOf(zone);
  if (!island) return null;
  let stateId = normalizeState(snapshot, current.stateId) ?? "normal";
  const zoneKey = normalize2(change.zoneId);
  if (zoneKey !== "") {
    const nextZone = findZone(snapshot, zoneKey);
    if (nextZone) {
      const nextFirst = firstIslandOf(nextZone);
      if (nextFirst) {
        zone = nextZone;
        island = nextFirst;
      }
    }
  }
  const islandKey = normalize2(change.islandId);
  if (islandKey !== "") {
    const nextIsland = resolveIslandInZone(snapshot, zone, islandKey);
    if (nextIsland) island = nextIsland;
  }
  const stateKey = normalize2(change.stateId);
  if (stateKey !== "") {
    const nextState = normalizeState(snapshot, stateKey);
    if (nextState) stateId = nextState;
  }
  const zoneId = normalize2(zone.id);
  const islandId = normalize2(island.id);
  if (zoneId === "" || islandId === "") return null;
  return { zoneId, islandId, stateId };
}
function copyItem(value) {
  return isObject(value) ? { ...value } : (
    /** @type {StarseaItem} */
    value
  );
}
function withAdded(value, added) {
  return isObject(value) ? { ...value, added } : (
    /** @type {StarseaViewItem} */
    value
  );
}
function buildIslandView(snapshot, selection = {}) {
  const { zoneId, islandId, stateId: rawStateId } = isObject(selection) ? selection : {};
  const zone = findZone(snapshot, zoneId);
  if (!zone) return null;
  const island = resolveIslandInZone(snapshot, zone, islandId);
  if (!island) return null;
  const stateId = normalizeState(snapshot, rawStateId) ?? "normal";
  const rawState = isObject(snapshot?.states) ? snapshot.states[stateId] : void 0;
  const state2 = normalizeStateEntry(rawState, stateId);
  const baseRaw = Array.isArray(island.base) ? island.base : [];
  const additions = isObject(island.additions) ? island.additions : {};
  const additionRaw = stateId !== "normal" && Array.isArray(additions[stateId]) ? additions[stateId] : [];
  const baseItems = baseRaw.map(copyItem);
  const additionItems = additionRaw.map(copyItem);
  const items = [
    ...baseItems.map((entry) => withAdded(entry, false)),
    ...additionItems.map((entry) => withAdded(entry, true))
  ];
  const grouped = new Map(CATEGORY_ORDER.map((category) => [category, []]));
  for (const entry of items) {
    const rawCategory = isObject(entry) ? normalize2(entry.category) : "";
    const category = grouped.has(rawCategory) ? rawCategory : "\u5176\u4ED6";
    grouped.get(category).push(entry);
  }
  const groups = [];
  for (const category of CATEGORY_ORDER) {
    const groupItems = grouped.get(category);
    if (groupItems.length > 0) groups.push({ category, items: groupItems });
  }
  const hasAdditions = additionItems.length > 0;
  const stateLabel = normalize2(state2.label) || STATE_LABELS[stateId];
  const emptyAdditionText = stateId !== "normal" && !hasAdditions ? `\u672A\u67E5\u5230\u8BE5\u5C9B\u4EC5\u5728${stateLabel}\u4E4B\u5C7F\u51FA\u73B0\u7684\u5177\u4F53\u7269\u54C1\u3002` : "";
  return {
    zone,
    island,
    stateId,
    state: state2,
    baseItems,
    additionItems,
    items,
    groups,
    hasAdditions,
    emptyAdditionText
  };
}
function rateForZone(snapshot, zoneId) {
  const key = normalize2(zoneId);
  if (key === "") return null;
  const zone = findZone(snapshot, key);
  const keyLower = key.toLowerCase();
  const rates = Array.isArray(snapshot?.rates) ? snapshot.rates : [];
  for (const rate of rates) {
    if (!isObject(rate)) continue;
    const rateZoneId = normalize2(rate.zoneId);
    const rateCode = normalize2(rate.code);
    const rateZoneName = normalize2(rate.zoneName);
    if (zone) {
      if (rateZoneId !== "" && rateZoneId === normalize2(zone.id)) return rate;
      const zoneCode = normalize2(zone.code);
      if (rateCode !== "" && zoneCode !== "" && rateCode.toLowerCase() === zoneCode.toLowerCase()) {
        return rate;
      }
      const zoneName = normalize2(zone.name);
      if (rateZoneName !== "" && zoneName !== "" && rateZoneName === zoneName) return rate;
    } else {
      if (rateZoneId !== "" && rateZoneId === key) return rate;
      if (rateCode !== "" && rateCode.toLowerCase() === keyLower) return rate;
      if (rateZoneName !== "" && rateZoneName === key) return rate;
    }
  }
  return null;
}
function conflictBelongsToZone(snapshot, conflict, zone) {
  if (!isObject(conflict)) return false;
  const key = normalize2(conflict.zoneId);
  if (key === "") return false;
  const resolved = findZone(snapshot, key);
  if (resolved) {
    return resolved === zone || normalize2(resolved.id) !== "" && normalize2(resolved.id) === normalize2(zone.id);
  }
  return normalize2(zone.id) === key || normalize2(zone.code) !== "" && normalize2(zone.code).toLowerCase() === key.toLowerCase() || normalize2(zone.name) === key;
}
function buildZoneView(snapshot, zoneId) {
  const zone = findZone(snapshot, zoneId);
  if (!zone) return null;
  const rate = rateForZone(snapshot, normalize2(zone.id) || zoneId);
  const conflictsRaw = Array.isArray(snapshot?.conflicts) ? snapshot.conflicts : [];
  const conflicts = conflictsRaw.filter((conflict) => conflictBelongsToZone(snapshot, conflict, zone));
  const islands = Array.isArray(zone.islands) ? zone.islands.slice() : [];
  return { zone, rate, conflicts, islands };
}

// src/client/views/starsea-styles.tsx
var import_jsx_runtime15 = require("react/jsx-runtime");
var STARSEA_CSS = `
.pp-starsea-root{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;container-type:inline-size;
  color:${C.ink};background:radial-gradient(130% 80% at 8% -8%,${C.paper} 0%,${C.cream} 46%,#F0E6D6 100%);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,system-ui,sans-serif;}
.pp-starsea-root *,.pp-starsea-root *::before,.pp-starsea-root *::after{box-sizing:border-box;}
.pp-starsea-root::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.5;
  background-image:radial-gradient(rgba(85,106,208,.10) .8px,transparent 1.1px),radial-gradient(rgba(181,119,49,.08) .8px,transparent 1.2px);
  background-size:19px 19px,31px 31px;background-position:2px 6px,13px 17px;}

.pp-starsea-head{position:relative;z-index:2;flex:none;display:flex;align-items:center;gap:9px;
  padding:14px 14px 11px;overflow:hidden;color:${C.cream};
  background:linear-gradient(135deg,#1E3A5F 0%,${C.night} 100%);}
.pp-starsea-head::after{content:"";position:absolute;right:-42px;top:-64px;width:150px;height:150px;border-radius:50%;
  background:radial-gradient(circle,rgba(143,211,232,.28),transparent 66%);pointer-events:none;}
.pp-starsea-back{position:relative;z-index:1;flex:none;display:inline-flex;align-items:center;gap:2px;height:30px;
  padding:0 9px;border-radius:10px;border:1px solid rgba(211,188,142,.42);background:rgba(251,243,226,.07);
  color:${C.cream};font-family:inherit;font-size:11px;font-weight:700;line-height:1;white-space:nowrap;cursor:pointer;
  transition:color .14s ease,border-color .14s ease,background .14s ease;}
.pp-starsea-back:hover{background:rgba(143,211,232,.16);border-color:rgba(143,211,232,.6);}
.pp-starsea-heading{position:relative;z-index:1;min-width:0;display:flex;flex-direction:column;gap:2px;}
.pp-starsea-title{margin:0;font-size:17px;font-weight:800;letter-spacing:.1em;line-height:1.2;color:${C.cream};}
.pp-starsea-sub{font-size:10px;color:rgba(251,243,226,.62);letter-spacing:.04em;line-height:1.45;}
.pp-starsea-head-chip{position:relative;z-index:1;flex:none;margin-left:auto;padding:2px 9px;border-radius:99px;
  font-size:9.5px;font-weight:800;letter-spacing:.08em;color:${C.night};white-space:nowrap;
  background:linear-gradient(180deg,#E8F7FC,${C.sky});border:1px solid rgba(85,106,208,.35);
  box-shadow:0 2px 6px rgba(6,12,24,.28);}

.pp-starsea-anchors{position:relative;z-index:2;flex:none;display:flex;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;
  padding:8px 14px;background:rgba(251,243,226,.96);border-bottom:1px solid rgba(211,188,142,.8);
  scrollbar-width:none;-webkit-overflow-scrolling:touch;}
.pp-starsea-anchors::-webkit-scrollbar{display:none;}
.pp-starsea-anchor{flex:none;padding:4px 11px;border-radius:99px;cursor:pointer;text-decoration:none;font-size:11px;
  font-weight:600;color:${C.inkSoft};background:rgba(255,253,246,.85);border:1px solid rgba(211,188,142,.85);
  transition:background .14s ease,color .14s ease,border-color .14s ease;}
.pp-starsea-anchor:hover{color:${C.ink};border-color:${C.sky};background:#FFFDF6;}

.pp-starsea-scroll{position:relative;z-index:1;flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:12px 14px 26px;
  scroll-behavior:smooth;}
.pp-starsea-scroll::-webkit-scrollbar{width:6px;}
.pp-starsea-scroll::-webkit-scrollbar-thumb{background:rgba(181,119,49,.28);border-radius:99px;}
.pp-starsea-scroll::-webkit-scrollbar-track{background:transparent;}
.pp-starsea-scroll-center{display:flex;flex-direction:column;justify-content:center;}

.pp-starsea-section{padding:2px 0 4px;scroll-margin-top:4px;}
.pp-starsea-section + .pp-starsea-section{margin-top:16px;padding-top:14px;border-top:1px dashed rgba(181,119,49,.28);}
.pp-starsea-section-head{margin:0 2px 8px;min-width:0;}
.pp-starsea-kicker{display:inline-block;margin-bottom:2px;font-size:9.5px;font-weight:800;letter-spacing:.14em;color:${C.brown};font-variant-numeric:tabular-nums;}
.pp-starsea-section-title{margin:0;font-size:15px;font-weight:800;letter-spacing:.06em;color:${C.ink};}
.pp-starsea-section-summary{margin:3px 0 0;font-size:10px;line-height:1.6;color:${C.inkSoft};}

.pp-starsea-points{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;}
.pp-starsea-point{display:flex;flex-direction:column;gap:3px;padding:7px 9px;border-radius:10px;
  background:rgba(255,253,246,.7);border:1px solid rgba(211,188,142,.55);}
.pp-starsea-point-text{font-size:11px;line-height:1.65;color:${C.ink};word-break:break-word;}
.pp-starsea-point-meta{display:flex;flex-wrap:wrap;align-items:center;gap:4px;}
.pp-starsea-measured{display:inline-block;padding:0 6px;border-radius:99px;font-size:8.5px;font-weight:800;line-height:1.7;
  color:#8A5A18;background:rgba(245,200,75,.22);border:1px solid rgba(181,119,49,.35);}
.pp-starsea-point-source{display:inline-block;padding:0 6px;border-radius:99px;font-size:8.5px;font-weight:600;line-height:1.7;
  color:${C.inkSoft};background:rgba(251,243,226,.9);border:1px solid rgba(211,188,142,.7);}

.pp-starsea-states{display:flex;flex-direction:column;gap:7px;margin-top:8px;}
.pp-starsea-state-card{padding:9px 10px;border-radius:12px;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.85);box-shadow:0 3px 10px rgba(122,101,80,.05);}
.pp-starsea-state-card-head{display:flex;flex-wrap:wrap;align-items:center;gap:4px 7px;}
.pp-starsea-state-name{margin:0;font-size:11.5px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-starsea-state-full{font-weight:600;color:${C.inkSoft};font-size:10px;}
.pp-starsea-state-badge{padding:1px 6px;border-radius:99px;font-size:8.5px;font-weight:800;color:#214A5E;
  background:rgba(143,211,232,.25);border:1px solid rgba(85,106,208,.28);}
.pp-starsea-state-card[data-starsea-state-card="rich"] .pp-starsea-state-badge{color:#8A5A18;background:rgba(245,200,75,.2);border-color:rgba(181,119,49,.35);}
.pp-starsea-state-card[data-starsea-state-card="bounty"] .pp-starsea-state-badge{color:#7A2E22;background:rgba(225,98,74,.14);border-color:rgba(225,98,74,.35);}
.pp-starsea-state-hint{margin:3px 0 0;font-size:9.5px;line-height:1.55;color:${C.inkSoft};}
.pp-starsea-mechanism-list{list-style:none;margin:5px 0 0;padding:0;display:flex;flex-direction:column;gap:3px;}
.pp-starsea-mechanism-list li{display:flex;flex-wrap:wrap;align-items:center;gap:3px 5px;font-size:9.5px;line-height:1.6;color:${C.inkSoft};}
.pp-starsea-mechanism{padding:8px 10px;border-radius:11px;background:rgba(255,253,246,.85);border:1px dashed rgba(181,119,49,.42);}
.pp-starsea-mechanism-title{display:block;margin-bottom:2px;font-size:9px;font-weight:800;letter-spacing:.1em;color:${C.brown};}

.pp-starsea-rates{display:flex;flex-direction:column;gap:6px;margin-top:9px;}
.pp-starsea-rate{padding:8px 10px;border-radius:12px;background:rgba(251,243,226,.85);border:1px solid rgba(211,188,142,.7);}
.pp-starsea-rate-head{display:flex;align-items:baseline;gap:6px;margin-bottom:4px;}
.pp-starsea-rate-zone{font-size:10.5px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-starsea-tiers{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:4px;}
.pp-starsea-tier{display:inline-flex;align-items:baseline;gap:4px;padding:2px 7px;border-radius:9px;font-size:9.5px;
  background:${C.paper};border:1px solid rgba(211,188,142,.85);color:${C.ink};}
.pp-starsea-tier-label{font-weight:700;}
.pp-starsea-tier-percent{font-weight:800;font-variant-numeric:tabular-nums;color:${C.brown};}
.pp-starsea-tier-unincluded{background:rgba(225,98,74,.08);border-style:dashed;border-color:rgba(225,98,74,.45);}
.pp-starsea-tier-flag{font-size:8px;font-weight:800;color:${C.coral};}
.pp-starsea-rate-note{margin:5px 0 0;font-size:9px;line-height:1.55;color:${C.inkSoft};}
.pp-starsea-conflict{margin:5px 0 0;padding:5px 7px;border-radius:8px;font-size:9px;line-height:1.55;
  color:#7A2E22;background:rgba(225,98,74,.08);border-left:2px solid ${C.coral};}
.pp-starsea-conflict-source{display:inline-block;margin-right:4px;font-weight:800;}

.pp-starsea-checklists{display:flex;flex-direction:column;gap:8px;}
.pp-starsea-checklist{padding:8px 10px;border-radius:12px;background:linear-gradient(180deg,#FFF9E6 0%,${C.cream} 100%);border:1px solid rgba(211,188,142,.8);}
.pp-starsea-checklist-head{display:flex;align-items:baseline;gap:6px;margin-bottom:3px;}
.pp-starsea-checklist-title{margin:0;font-size:11px;font-weight:800;letter-spacing:.05em;color:${C.ink};}
.pp-starsea-checklist-count{font-size:8.5px;font-weight:700;color:${C.brown};}
.pp-starsea-checklist-list{margin:0;padding:0 0 0 16px;display:flex;flex-direction:column;gap:3px;}
.pp-starsea-checklist-list li{font-size:10px;line-height:1.6;color:${C.ink};}
.pp-starsea-checklist-list li::marker{color:${C.brown};font-weight:700;font-size:9px;}

.pp-starsea-query{display:flex;flex-direction:column;gap:9px;}
.pp-starsea-control-label{display:flex;align-items:baseline;gap:5px;margin:0 0 4px 2px;font-size:9px;font-weight:800;letter-spacing:.1em;color:${C.brown};}
.pp-starsea-control-label small{font-weight:600;letter-spacing:0;font-size:9px;color:${C.inkSoft};}
.pp-starsea-zones{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;}
.pp-starsea-zone-btn{display:flex;flex-direction:column;align-items:center;gap:1px;padding:6px 4px;border-radius:11px;cursor:pointer;
  font-family:inherit;color:${C.ink};background:${C.paper};border:1px solid rgba(211,188,142,.9);
  transition:background .14s ease,color .14s ease,border-color .14s ease;}
.pp-starsea-zone-btn:hover{border-color:${C.sky};}
.pp-starsea-zone-btn[aria-pressed="true"]{color:${C.cream};background:linear-gradient(135deg,#1E3A5F 0%,${C.night} 100%);border-color:${C.night};box-shadow:0 3px 8px rgba(18,35,60,.22);}
.pp-starsea-zone-name{font-size:11px;font-weight:800;letter-spacing:.04em;line-height:1.3;}
.pp-starsea-zone-code{font-size:8px;font-weight:700;letter-spacing:.08em;opacity:.72;}
.pp-starsea-zone-common{padding:8px 10px;border-radius:12px;background:rgba(255,253,246,.85);border:1px solid rgba(211,188,142,.65);}
.pp-starsea-zone-common-title{margin-bottom:4px;font-size:9.5px;font-weight:800;letter-spacing:.05em;color:${C.ink};}
.pp-starsea-zone-common-note{margin:5px 0 0;font-size:9px;line-height:1.55;color:${C.inkSoft};}
.pp-starsea-islands-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;}
.pp-starsea-island-btn{display:flex;align-items:baseline;justify-content:center;gap:3px;min-width:0;padding:5px 3px;border-radius:9px;cursor:pointer;
  font-family:inherit;font-size:10px;color:${C.ink};background:${C.paper};border:1px solid rgba(211,188,142,.8);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:background .14s ease,color .14s ease,border-color .14s ease;}
.pp-starsea-island-btn:hover{border-color:${C.sky};}
.pp-starsea-island-btn[aria-pressed="true"]{color:${C.ink};font-weight:800;background:linear-gradient(180deg,#FFE9A8,${C.gold});border-color:${C.goldDeep};box-shadow:0 2px 6px rgba(122,101,80,.16);}
.pp-starsea-island-no{font-size:8px;font-weight:800;color:${C.brown};font-variant-numeric:tabular-nums;}
.pp-starsea-island-btn[aria-pressed="true"] .pp-starsea-island-no{color:#8A5A18;}
.pp-starsea-island-name{overflow:hidden;text-overflow:ellipsis;}
.pp-starsea-island-unlock{margin:0;padding:6px 8px;border-radius:9px;font-size:9.5px;line-height:1.55;color:#8A5A18;
  background:rgba(245,200,75,.14);border:1px dashed rgba(181,119,49,.45);}
.pp-starsea-state-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;}
.pp-starsea-state-btn{display:flex;flex-direction:column;align-items:center;gap:1px;padding:6px 4px;border-radius:11px;cursor:pointer;
  font-family:inherit;color:${C.ink};background:${C.paper};border:1px solid rgba(211,188,142,.9);
  transition:background .14s ease,color .14s ease,border-color .14s ease;}
.pp-starsea-state-btn:hover{border-color:${C.sky};}
.pp-starsea-state-btn[aria-pressed="true"]{color:${C.cream};background:linear-gradient(135deg,${C.blue} 0%,#3F52A8 100%);border-color:${C.blue};box-shadow:0 3px 8px rgba(85,106,208,.25);}
.pp-starsea-state-btn-label{font-size:11px;font-weight:800;letter-spacing:.05em;line-height:1.3;}

.pp-starsea-result{display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:14px;
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 4px 12px rgba(122,101,80,.07),inset 0 1px 0 #fff;}
.pp-starsea-result-head{display:flex;flex-wrap:wrap;align-items:center;gap:5px 7px;}
.pp-starsea-result-island{font-size:13px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-starsea-result-island-no{margin-right:2px;font-size:9px;font-weight:800;color:${C.brown};font-variant-numeric:tabular-nums;}
.pp-starsea-result-state{padding:1px 8px;border-radius:99px;font-size:9px;font-weight:800;letter-spacing:.04em;color:#214A5E;
  background:rgba(143,211,232,.25);border:1px solid rgba(85,106,208,.28);}
.pp-starsea-result[data-starsea-result-state="rich"] .pp-starsea-result-state{color:#8A5A18;background:rgba(245,200,75,.2);border-color:rgba(181,119,49,.35);}
.pp-starsea-result[data-starsea-result-state="bounty"] .pp-starsea-result-state{color:#7A2E22;background:rgba(225,98,74,.14);border-color:rgba(225,98,74,.35);}
.pp-starsea-badge{margin-left:auto;padding:1px 8px;border-radius:99px;font-size:8.5px;font-weight:800;color:#8A5A18;
  background:rgba(245,200,75,.22);border:1px solid rgba(181,119,49,.35);}
.pp-starsea-result[data-starsea-result-state="bounty"] .pp-starsea-badge{color:#7A2E22;background:rgba(225,98,74,.14);border-color:rgba(225,98,74,.35);}
.pp-starsea-tip{margin:0;padding:6px 8px;border-radius:9px;font-size:9.5px;line-height:1.55;color:${C.inkSoft};
  background:rgba(251,243,226,.85);border:1px dashed rgba(181,119,49,.32);}
.pp-starsea-groups{display:flex;flex-direction:column;gap:7px;}
.pp-starsea-group{padding:7px 8px 8px;border-radius:11px;background:rgba(255,253,246,.8);border:1px solid rgba(211,188,142,.55);}
.pp-starsea-group-title{display:flex;align-items:baseline;gap:6px;margin:0 0 5px;font-size:10px;font-weight:800;letter-spacing:.05em;color:${C.ink};}
.pp-starsea-group-count{padding:0 5px;border-radius:99px;font-size:8px;font-weight:800;color:${C.brown};background:rgba(245,200,75,.2);border:1px solid rgba(181,119,49,.3);font-variant-numeric:tabular-nums;}
.pp-starsea-items{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:4px;}
.pp-starsea-item{display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:8px;font-size:10px;line-height:1.6;
  color:${C.ink};background:${C.paper};border:1px solid rgba(211,188,142,.7);}
.pp-starsea-item-added{background:linear-gradient(180deg,#FFE9A8,${C.gold});border-color:${C.goldDeep};font-weight:700;}
.pp-starsea-added-badge{padding:0 5px;border-radius:99px;font-size:7.5px;font-weight:800;line-height:1.7;color:#8A5A18;background:rgba(255,253,246,.72);border:1px solid rgba(181,119,49,.35);}
.pp-starsea-addition-empty{margin:0;padding:7px 8px;border-radius:10px;font-size:10px;line-height:1.6;text-align:center;color:${C.inkSoft};background:rgba(251,243,226,.85);border:1px dashed rgba(181,119,49,.4);}

.pp-starsea-sources{margin-top:18px;padding-top:12px;border-top:1px dashed rgba(181,119,49,.28);font-size:9.5px;line-height:1.6;color:${C.inkSoft};}
.pp-starsea-disclaimer{display:inline-block;margin-bottom:5px;padding:2px 8px;border-radius:99px;font-size:9px;font-weight:800;
  color:#7A2E22;background:rgba(225,98,74,.1);border:1px solid rgba(225,98,74,.32);}
.pp-starsea-source-note{margin:0 0 6px;}
.pp-starsea-source-list{list-style:none;margin:0 0 6px;padding:0;display:flex;flex-direction:column;gap:3px;}
.pp-starsea-source-list li{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px;}
.pp-starsea-source-list a{color:${C.brown};text-decoration:underline;text-underline-offset:2px;word-break:break-all;}
.pp-starsea-source-date{font-size:8.5px;color:${C.inkSoft};opacity:.85;}
.pp-starsea-meta{margin:0;font-size:9px;}

.pp-starsea-empty{display:flex;flex-direction:column;align-items:center;gap:8px;padding:28px 18px;text-align:center;}
.pp-starsea-empty-mark{width:44px;height:44px;display:grid;place-items:center;border-radius:50%;font-size:18px;color:${C.brown};
  background:linear-gradient(180deg,#FFF9E6 0%,${C.cream} 100%);border:1px solid rgba(181,119,49,.35);box-shadow:0 4px 12px rgba(122,101,80,.08);}
.pp-starsea-empty-title{margin:0;font-size:13px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-starsea-empty-hint{margin:0;font-size:11px;line-height:1.65;color:${C.inkSoft};word-break:break-word;}
.pp-starsea-empty-action{margin-top:2px;padding:6px 16px;border-radius:99px;cursor:pointer;font-family:inherit;font-size:11px;font-weight:800;
  color:${C.ink};background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.45);
  box-shadow:0 2px 6px rgba(122,101,80,.14);transition:filter .14s ease;}
.pp-starsea-empty-action:hover{filter:brightness(1.04);}

@container (max-width: 300px){
  .pp-starsea-islands-grid{grid-template-columns:repeat(2,minmax(0,1fr));}
  .pp-starsea-zones{grid-template-columns:repeat(2,minmax(0,1fr));}
}
`;
function StarseaStyles() {
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("style", { children: STARSEA_CSS });
}

// src/client/views/StarseaGuide.tsx
var import_jsx_runtime16 = require("react/jsx-runtime");
var ANCHORS = [
  { id: "unlock", label: "\u51C6\u5907" },
  { id: "states", label: "\u767B\u5C9B" },
  { id: "vitality", label: "\u751F\u606F\u503C" },
  { id: "drift", label: "\u6536\u83B7" },
  { id: "companions", label: "\u53CB\u90BB" },
  { id: "gates", label: "\u661F\u95E8" },
  { id: "islands", label: "\u661F\u5C7F\u4EA7\u51FA" }
];
var RULE_SECTION_IDS = ["unlock", "states", "vitality", "drift", "companions", "gates"];
function asSelection(value) {
  if (value == null || typeof value !== "object") return null;
  const record = value;
  if (typeof record.zoneId !== "string" || typeof record.islandId !== "string" || typeof record.stateId !== "string") {
    return null;
  }
  return { zoneId: record.zoneId, islandId: record.islandId, stateId: record.stateId };
}
function resolveInitialSelection(starsea, initial) {
  const base = asSelection(defaultSelection(starsea));
  if (!base) return null;
  if (!initial || initial.zoneId === void 0 && initial.islandId === void 0 && initial.stateId === void 0) {
    return base;
  }
  return asSelection(nextSelection(starsea, base, initial)) ?? base;
}
function StarseaBackButton({ onBack }) {
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
    "button",
    {
      type: "button",
      className: "pp-starsea-back",
      "data-starsea-back": "true",
      "aria-label": "\u8FD4\u56DE\u653B\u7565",
      onClick: onBack,
      children: "\u2039 \u653B\u7565"
    }
  );
}
function StarseaHead({ onBack }) {
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "pp-starsea-head", "data-starsea-head": "true", children: [
    onBack ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(StarseaBackButton, { onBack }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "pp-starsea-heading", children: [
      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("h2", { className: "pp-starsea-title", children: "\u661F\u6D77\u65C5\u884C" }),
      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-sub", children: "\u767B\u5C9B\u72B6\u6001\u3001\u4E09\u6863\u4EA7\u51FA\u4E0E\u51FA\u884C\u6E05\u5355\u3002" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-head-chip", children: "\u661F\u6D77" })
  ] });
}
function StarseaGuide(props) {
  const { starsea, onBack } = props;
  const [selection, setSelection] = (0, import_react9.useState)(
    () => resolveInitialSelection(starsea, props.initialSelection)
  );
  const goBack = (0, import_react9.useCallback)(() => {
    writeClientLog("info", "starsea.back", {});
    onBack?.();
  }, [onBack]);
  const patchSelection = (0, import_react9.useCallback)(
    (kind, patch) => {
      if (!selection) return;
      const next = asSelection(nextSelection(starsea, selection, patch));
      if (!next) return;
      const from = kind === "zone" ? selection.zoneId : kind === "island" ? selection.islandId : selection.stateId;
      const to = kind === "zone" ? next.zoneId : kind === "island" ? next.islandId : next.stateId;
      if (from !== to) writeClientLog("info", "starsea.select", { kind, from, to });
      setSelection(next);
    },
    [selection, starsea]
  );
  const zoneView = selection ? buildZoneView(starsea, selection.zoneId) : null;
  const view = selection ? buildIslandView(starsea, selection) : null;
  const rules = RULE_SECTION_IDS.map((id) => {
    const source = (starsea.guide?.sections ?? []).find((section) => section.id === id);
    return source ? { ...source, id } : null;
  }).filter((section) => section !== null);
  const checklist = starsea.guide?.checklist;
  const generated = typeof starsea.generatedAt === "string" ? starsea.generatedAt.slice(0, 10) : "";
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "pp-starsea-root", "data-starsea-root": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(StarseaStyles, {}),
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(StarseaHead, { onBack: goBack }),
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("nav", { className: "pp-starsea-anchors", "aria-label": "\u661F\u6D77\u65C5\u884C\u653B\u7565\u5206\u533A", children: ANCHORS.map((anchor) => /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      "a",
      {
        className: "pp-starsea-anchor",
        href: `#pp-starsea-${anchor.id}`,
        "data-starsea-anchor": anchor.id,
        children: anchor.label
      },
      anchor.id
    )) }),
    /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "pp-starsea-scroll", children: [
      rules.map((section, index) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
        "section",
        {
          id: `pp-starsea-${section.id}`,
          className: "pp-starsea-section",
          "data-starsea-section": section.id,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(SectionHead, { index: `0${index + 1}`, title: section.title, summary: section.summary }),
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("ul", { className: "pp-starsea-points", children: (section.points ?? []).map((point, pointIndex) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("li", { className: "pp-starsea-point", "data-starsea-point": pointIndex + 1, children: [
              /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-point-text", children: point.text }),
              /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(PointMeta, { measured: point.measured, source: point.source })
            ] }, pointIndex)) }),
            section.id === "states" ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(StatesDetail, { starsea }) : null
          ]
        },
        section.id
      )),
      checklist ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("section", { id: "pp-starsea-checklist", className: "pp-starsea-section", "data-starsea-section": "checklist", children: [
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(SectionHead, { index: "\u6E05\u5355", title: "\u51FA\u884C\u6E05\u5355", summary: "\u6BCF\u5929\u51FA\u53D1\u524D\u770B\u4E00\u773C\uFF1B\u6BCF\u6B21\u51FA\u884C\u6309\u6E05\u5355\u9010\u9879\u786E\u8BA4\u3002" }),
        /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "pp-starsea-checklists", children: [
          /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(ChecklistBlock, { id: "daily", title: "\u6BCF\u65E5", items: checklist.daily ?? [] }),
          /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(ChecklistBlock, { id: "trip", title: "\u6BCF\u6B21\u51FA\u884C", items: checklist.trip ?? [] })
        ] })
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("section", { id: "pp-starsea-islands", className: "pp-starsea-section", "data-starsea-section": "islands", children: [
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
          SectionHead,
          {
            index: "07",
            title: "\u661F\u5C7F\u4EA7\u51FA",
            summary: "\u5148\u9009\u533A\u57DF\u4E0E\u661F\u5C7F\uFF0C\u518D\u770B\u666E\u901A / \u4E30\u5BCC / \u4E30\u9976\u4E09\u6863\u4EA7\u51FA\uFF1B\u8FFD\u52A0\u7269\u54C1\u5355\u72EC\u6807\u51FA\u3002"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "pp-starsea-query", children: [
          selection === null ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "pp-starsea-addition-empty", children: "\u661F\u5C7F\u6570\u636E\u8FD8\u6CA1\u6574\u7406\u597D\uFF0C\u5148\u53BB\u522B\u7684\u5206\u533A\u770B\u770B\u5427\u3002" }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("p", { className: "pp-starsea-control-label", children: [
              "\u533A\u57DF ",
              /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("small", { children: "\u9009\u62E9\u6240\u5728\u661F\u6D77" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("div", { className: "pp-starsea-zones", children: (starsea.zones ?? []).map((zone) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
              "button",
              {
                type: "button",
                className: "pp-starsea-zone-btn",
                "data-starsea-zone": zone.id,
                "aria-pressed": selection?.zoneId === zone.id,
                onClick: () => patchSelection("zone", { zoneId: zone.id }),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-zone-name", children: zone.name }),
                  /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-zone-code", children: zone.code })
                ]
              },
              zone.id
            )) })
          ] }),
          zoneView ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(import_jsx_runtime16.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(ZoneCommon, { zone: zoneView.zone }),
            zoneView.rate ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(RateBlock, { rate: zoneView.rate, conflicts: zoneView.conflicts }) : zoneView.conflicts.map((conflict, index) => /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(ConflictNote, { conflict }, index))
          ] }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("p", { className: "pp-starsea-control-label", children: [
              "\u661F\u5C7F ",
              /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("small", { children: [
                "\u5171 ",
                zoneView?.islands.length ?? 0,
                " \u5EA7"
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("div", { className: "pp-starsea-islands-grid", children: (zoneView?.islands ?? []).map((island) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
              "button",
              {
                type: "button",
                className: "pp-starsea-island-btn",
                "data-starsea-island": island.id,
                "aria-pressed": selection?.islandId === island.id,
                onClick: () => patchSelection("island", { islandId: island.id }),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-island-no", children: island.no }),
                  /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-island-name", children: island.name })
                ]
              },
              island.id
            )) })
          ] }),
          view?.island.unlockNote ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "pp-starsea-island-unlock", "data-starsea-island-unlock": "true", children: view.island.unlockNote }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("p", { className: "pp-starsea-control-label", children: [
              "\u767B\u5C9B\u72B6\u6001 ",
              /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("small", { children: "\u666E\u901A / \u4E30\u5BCC / \u4E30\u9976" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("div", { className: "pp-starsea-state-row", role: "group", "aria-label": "\u767B\u5C9B\u72B6\u6001", children: STATE_IDS.map((stateId) => {
              const state2 = starsea.states?.[stateId];
              const label = state2?.label ?? stateId;
              return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
                "button",
                {
                  type: "button",
                  className: "pp-starsea-state-btn",
                  "data-starsea-state": stateId,
                  "aria-pressed": selection?.stateId === stateId,
                  onClick: () => patchSelection("state", { stateId }),
                  children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-state-btn-label", children: label })
                },
                stateId
              );
            }) })
          ] }),
          view ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(IslandResult, { view }) : null
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("footer", { className: "pp-starsea-sources", "data-starsea-section": "sources", children: [
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("div", { className: "pp-starsea-disclaimer", "data-starsea-disclaimer": "true", children: "\u793E\u533A\u6574\u7406\uFF0C\u7248\u672C\u5DEE\u5F02\u4EE5\u6E38\u620F\u5185\u4E3A\u51C6" }),
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "pp-starsea-source-note", children: starsea.sourceNote }),
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("ul", { className: "pp-starsea-source-list", children: (starsea.sources ?? []).map((source) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("li", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("a", { href: source.url, target: "_blank", rel: "noreferrer noopener", children: source.label }),
          source.date ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-source-date", children: source.date }) : null
        ] }, source.url)) }),
        /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("p", { className: "pp-starsea-meta", children: [
          "\u6574\u7406\u65E5\u671F\uFF1A",
          /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { "data-starsea-generated-at": starsea.generatedAt, children: generated }),
          " \xB7 \u7248\u672C v",
          starsea.version
        ] })
      ] })
    ] })
  ] });
}
function SectionHead({ index, title, summary }) {
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("header", { className: "pp-starsea-section-head", children: [
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-kicker", children: index }),
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("h3", { className: "pp-starsea-section-title", children: title }),
    summary ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "pp-starsea-section-summary", children: summary }) : null
  ] });
}
function PointMeta({ measured, source }) {
  if (!measured && !source) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { className: "pp-starsea-point-meta", children: [
    measured ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-measured", children: "\u5B9E\u6D4B" }) : null,
    source ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { className: "pp-starsea-point-source", children: [
      "\u6765\u6E90\uFF1A",
      source
    ] }) : null
  ] });
}
function MechanismList({ items }) {
  if (!items || items.length === 0) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("ul", { className: "pp-starsea-mechanism-list", children: items.map((entry, index) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("li", { children: [
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { children: entry.text }),
    entry.source ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { className: "pp-starsea-point-source", children: [
      "\u6765\u6E90\uFF1A",
      entry.source
    ] }) : null
  ] }, index)) });
}
function StateCard({ id, state: state2 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("article", { className: "pp-starsea-state-card", "data-starsea-state-card": id, children: [
    /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "pp-starsea-state-card-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("h4", { className: "pp-starsea-state-name", children: [
        state2.label,
        state2.fullLabel ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { className: "pp-starsea-state-full", children: [
          " \xB7 ",
          state2.fullLabel
        ] }) : null
      ] }),
      state2.badge ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-state-badge", children: state2.badge }) : null
    ] }),
    state2.hint ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "pp-starsea-state-hint", children: state2.hint }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(MechanismList, { items: state2.mechanism })
  ] });
}
function ConflictNote({ conflict }) {
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("p", { className: "pp-starsea-conflict", "data-starsea-conflict": conflict.zoneId, children: [
    conflict.source ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { className: "pp-starsea-conflict-source", children: [
      "\u6765\u6E90\uFF1A",
      conflict.source
    ] }) : null,
    conflict.note
  ] });
}
function RateBlock({
  rate,
  conflicts,
  compact
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
    "div",
    {
      className: `pp-starsea-rate${compact ? " pp-starsea-rate-compact" : ""}`,
      "data-starsea-rate": rate.zoneId,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("div", { className: "pp-starsea-rate-head", children: /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { className: "pp-starsea-rate-zone", children: [
          rate.zoneName,
          " ",
          rate.code,
          " \u767B\u5C9B\u6982\u7387"
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("ul", { className: "pp-starsea-tiers", children: (rate.tiers ?? []).map((tier, index) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
          "li",
          {
            className: `pp-starsea-tier${tier.included ? "" : " pp-starsea-tier-unincluded"}`,
            "data-starsea-tier": tier.stateId ?? tier.label,
            "data-included": tier.included ? "true" : "false",
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-tier-label", children: tier.label }),
              /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { className: "pp-starsea-tier-percent", children: [
                tier.percent,
                "%"
              ] }),
              !tier.included ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-tier-flag", children: "\u672A\u6536\u5F55" }) : null
            ]
          },
          index
        )) }),
        rate.note ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "pp-starsea-rate-note", children: rate.note }) : null,
        (conflicts ?? []).map((conflict, index) => /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(ConflictNote, { conflict }, index))
      ]
    }
  );
}
function StatesDetail({ starsea }) {
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { "data-starsea-states": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("div", { className: "pp-starsea-states", children: STATE_IDS.map((stateId) => {
      const state2 = starsea.states?.[stateId];
      return state2 ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(StateCard, { id: stateId, state: state2 }, stateId) : null;
    }) }),
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("div", { className: "pp-starsea-rates", children: (starsea.rates ?? []).map((rate) => /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      RateBlock,
      {
        rate,
        conflicts: (starsea.conflicts ?? []).filter((conflict) => conflict.zoneId === rate.zoneId)
      },
      rate.zoneId
    )) })
  ] });
}
function ChecklistBlock({
  id,
  title,
  items
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "pp-starsea-checklist", "data-starsea-checklist": id, children: [
    /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "pp-starsea-checklist-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("h4", { className: "pp-starsea-checklist-title", children: title }),
      /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { className: "pp-starsea-checklist-count", children: [
        items.length,
        " \u9879"
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("ol", { className: "pp-starsea-checklist-list", children: items.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("li", { children: item }, index)) })
  ] });
}
function ZoneCommon({ zone }) {
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "pp-starsea-zone-common", "data-starsea-zone-common": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "pp-starsea-zone-common-title", children: [
      "\u533A\u57DF\u901A\u7528\u4EA7\u51FA \xB7 ",
      zone.name,
      " ",
      zone.code
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("ul", { className: "pp-starsea-items", children: (zone.common ?? []).map((name2, index) => /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("li", { className: "pp-starsea-item", "data-starsea-common": name2, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-item-name", children: name2 }) }, `${name2}-${index}`)) }),
    zone.commonNote ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "pp-starsea-zone-common-note", children: zone.commonNote }) : null
  ] });
}
function IslandResult({ view }) {
  const stateTitle = view.state.fullLabel ? `${view.state.label} \xB7 ${view.state.fullLabel}` : view.state.label;
  const addedBadge = view.state.badge ?? `\u4EC5\u5728${view.state.label}\u4E4B\u5C7F\u51FA\u73B0`;
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
    "div",
    {
      className: "pp-starsea-result",
      "data-starsea-result": "true",
      "data-starsea-result-state": view.stateId,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "pp-starsea-result-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { className: "pp-starsea-result-island", children: [
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-result-island-no", children: view.island.no }),
            view.island.name
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-result-state", "data-starsea-result-state": view.stateId, children: stateTitle }),
          view.state.badge ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-badge", children: view.state.badge }) : null
        ] }),
        view.state.hint ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "pp-starsea-state-hint", children: view.state.hint }) : null,
        view.stateId === "normal" ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "pp-starsea-tip", "data-starsea-normal-tip": "true", children: "\u666E\u901A\u6001\u53EA\u5217\u57FA\u7840\u4EA7\u51FA\uFF1B\u5207\u6362\u5230\u4E30\u5BCC\u6216\u4E30\u9976\u53EF\u67E5\u770B\u72B6\u6001\u9650\u5B9A\u8FFD\u52A0\u7269\u54C1\u4E0E\u673A\u5236\u8BF4\u660E\u3002" }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("div", { className: "pp-starsea-groups", children: view.groups.map((group) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
          "div",
          {
            className: "pp-starsea-group",
            "data-starsea-group": group.category,
            "data-starsea-count": group.items.length,
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("h5", { className: "pp-starsea-group-title", children: [
                /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { children: group.category }),
                /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-group-count", children: group.items.length })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("ul", { className: "pp-starsea-items", children: group.items.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
                "li",
                {
                  className: `pp-starsea-item${item.added ? " pp-starsea-item-added" : ""}`,
                  "data-starsea-item": item.name,
                  "data-starsea-added": item.added ? "true" : void 0,
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-item-name", children: item.name }),
                    item.added ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-added-badge", children: addedBadge }) : null
                  ]
                },
                `${item.name}-${index}`
              )) })
            ]
          },
          group.category
        )) }),
        view.stateId !== "normal" ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(import_jsx_runtime16.Fragment, { children: [
          !view.hasAdditions && view.emptyAdditionText ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "pp-starsea-addition-empty", "data-starsea-addition-empty": "true", children: view.emptyAdditionText }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "pp-starsea-mechanism", "data-starsea-mechanism": view.stateId, children: [
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "pp-starsea-mechanism-title", children: "\u673A\u5236\u8BF4\u660E" }),
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(MechanismList, { items: view.state.mechanism })
          ] })
        ] }) : null
      ]
    }
  );
}

// src/client/views/GuideFlow.tsx
var import_jsx_runtime17 = require("react/jsx-runtime");
var GUIDE_FLOW_CSS = `
.pp-guide-root{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;}
.pp-guide-root>*{box-sizing:border-box;flex:1 1 auto;min-height:0;}
`;
function GuideFlow({
  flowers,
  fishing,
  fishingBusy = false,
  fishingError = "",
  money,
  moneyBusy = false,
  moneyError = "",
  starsea,
  starseaBusy = false,
  starseaError = "",
  initialStage,
  onRequestFishing,
  onRetryFishing,
  onRequestMoney,
  onRetryMoney,
  onRequestStarsea,
  onRetryStarsea
}) {
  const [stage, setStage] = (0, import_react10.useState)(initialStage ?? "home");
  const [familyId, setFamilyId] = (0, import_react10.useState)("");
  const [moneyOpened, setMoneyOpened] = (0, import_react10.useState)(initialStage === "money");
  const [starseaOpened, setStarseaOpened] = (0, import_react10.useState)(initialStage === "starsea");
  const showHome = (0, import_react10.useCallback)(() => setStage("home"), []);
  const showList = (0, import_react10.useCallback)(() => setStage("list"), []);
  const closeStarsea = (0, import_react10.useCallback)(() => {
    writeClientLog("info", "starsea.back", {});
    showHome();
  }, [showHome]);
  const openModule = (0, import_react10.useCallback)(
    (id) => {
      if (id === "fishing") {
        setStage("fishing");
        onRequestFishing?.();
        return;
      }
      if (id === "money") {
        setMoneyOpened(true);
        setStage("money");
        onRequestMoney?.();
        return;
      }
      if (id === "starsea") {
        setStarseaOpened(true);
        setStage("starsea");
        onRequestStarsea?.();
        return;
      }
      setStage("list");
    },
    [onRequestFishing, onRequestMoney, onRequestStarsea]
  );
  const pickFamily = (0, import_react10.useCallback)((id) => {
    setFamilyId(id);
    setStage("family");
  }, []);
  const snapshot = fishing ?? null;
  const fishingPending = fishingBusy || snapshot === null;
  return /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-flower-root pp-guide-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("style", { children: GUIDE_FLOW_CSS }),
    stage === "home" ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(GuidesHome, { onOpenModule: openModule }) : null,
    stage === "list" ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(FlowerFamilyList, { flowers, onPickFamily: pickFamily, onHome: showHome }) : null,
    stage === "family" ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
      FlowerFamilyView,
      {
        flowers,
        familyId,
        onBack: showList,
        onPickFamily: pickFamily
      }
    ) : null,
    stage === "fishing" ? fishingError !== "" ? /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-fishing-root", children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(FishingStyles, {}),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(FishingShellHead, { onBack: showHome }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { className: "pp-fishing-scroll pp-fishing-scroll-center", children: /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-fishing-empty", "data-fishing-error": "true", children: [
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { className: "pp-fishing-empty-mark", "aria-hidden": "true", children: "\u25C7" }),
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("p", { className: "pp-fishing-empty-title", children: "\u9493\u9C7C\u7B14\u8BB0\u53D6\u4E0D\u56DE\u6765" }),
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("p", { className: "pp-fishing-empty-hint", children: fishingError }),
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
          "button",
          {
            type: "button",
            className: "pp-fishing-empty-action",
            "data-fishing-retry": "true",
            onClick: onRetryFishing,
            children: "\u91CD\u8BD5"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
          "button",
          {
            type: "button",
            className: "pp-fishing-empty-action",
            style: { marginLeft: "8px" },
            onClick: showHome,
            children: "\u8FD4\u56DE"
          }
        )
      ] }) })
    ] }) : fishingPending ? /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-fishing-root", children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(FishingStyles, {}),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(FishingShellHead, { onBack: showHome }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { className: "pp-fishing-scroll pp-fishing-scroll-center", children: /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-fishing-empty", "data-fishing-busy": "true", children: [
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { className: "pp-fishing-empty-mark", "aria-hidden": "true", children: "\u2026" }),
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("p", { className: "pp-fishing-empty-title", children: "\u6B63\u5728\u53D6\u9493\u9C7C\u7B14\u8BB0\u2026" }),
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("p", { className: "pp-fishing-empty-hint", children: "\u9493\u70B9\u3001\u6E14\u573A\u4E0E\u6536\u76CA\u9A6C\u4E0A\u5C31\u6765\u3002" })
      ] }) })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(FishingGuide, { snapshot, onBack: showHome }) : null,
    moneyOpened ? /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(
      "div",
      {
        className: "pp-guide-money-stage",
        hidden: stage !== "money",
        style: {
          display: stage === "money" ? "flex" : "none",
          flexDirection: "column",
          flex: "1 1 auto",
          minHeight: 0
        },
        children: [
          money != null ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(MoneyGuide, { money, onBack: showHome }) : null,
          stage === "money" && money == null && moneyError !== "" ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(MoneyShell, { onBack: showHome, children: /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-money-empty", "data-money-error": "true", children: [
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { className: "pp-money-empty-mark", "aria-hidden": "true", children: "\u25C7" }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("p", { className: "pp-money-empty-title", children: "\u8D5A\u5927\u94B1\u653B\u7565\u53D6\u4E0D\u56DE\u6765" }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("p", { className: "pp-money-empty-hint", children: moneyError }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
              "button",
              {
                type: "button",
                className: "pp-money-empty-action",
                "data-money-retry": "true",
                onClick: onRetryMoney,
                children: "\u91CD\u8BD5"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
              "button",
              {
                type: "button",
                className: "pp-money-empty-action",
                style: { marginLeft: "8px" },
                onClick: showHome,
                children: "\u8FD4\u56DE"
              }
            )
          ] }) }) : null,
          stage === "money" && money == null && moneyError === "" ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(MoneyShell, { onBack: showHome, children: /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-money-empty", "data-money-busy": "true", children: [
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { className: "pp-money-empty-mark", "aria-hidden": "true", children: "\u2026" }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("p", { className: "pp-money-empty-title", children: "\u6B63\u5728\u53D6\u8D5A\u5927\u94B1\u653B\u7565\u2026" }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("p", { className: "pp-money-empty-hint", children: "\u6BCF\u65E5\u987A\u5E8F\u3001\u5FC5\u505A\u4E0E\u6536\u76CA\u6807\u5C3A\u9A6C\u4E0A\u5C31\u6765\u3002" })
          ] }) }) : null
        ]
      }
    ) : null,
    starseaOpened ? /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(
      "div",
      {
        className: "pp-guide-starsea-stage",
        hidden: stage !== "starsea",
        style: {
          display: stage === "starsea" ? "flex" : "none",
          flexDirection: "column",
          flex: "1 1 auto",
          minHeight: 0
        },
        children: [
          starsea != null ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(StarseaGuide, { starsea, onBack: showHome }) : null,
          stage === "starsea" && starsea == null && starseaError !== "" ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(StarseaShell, { onBack: closeStarsea, children: /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-starsea-empty", "data-starsea-error": "true", children: [
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { className: "pp-starsea-empty-mark", "aria-hidden": "true", children: "\u25C7" }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("p", { className: "pp-starsea-empty-title", children: "\u661F\u6D77\u65C5\u884C\u6570\u636E\u53D6\u4E0D\u56DE\u6765" }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("p", { className: "pp-starsea-empty-hint", children: starseaError }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
              "button",
              {
                type: "button",
                className: "pp-starsea-empty-action",
                "data-starsea-retry": "true",
                onClick: onRetryStarsea,
                children: "\u91CD\u8BD5"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
              "button",
              {
                type: "button",
                className: "pp-starsea-empty-action",
                style: { marginLeft: "8px" },
                onClick: closeStarsea,
                children: "\u8FD4\u56DE"
              }
            )
          ] }) }) : null,
          stage === "starsea" && starsea == null && starseaError === "" ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(StarseaShell, { onBack: closeStarsea, children: /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-starsea-empty", "data-starsea-busy": "true", children: [
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { className: "pp-starsea-empty-mark", "aria-hidden": "true", children: "\u2026" }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("p", { className: "pp-starsea-empty-title", children: "\u6B63\u5728\u6574\u7406\u661F\u6D77\u65C5\u884C\u2026" }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("p", { className: "pp-starsea-empty-hint", children: "\u767B\u5C9B\u72B6\u6001\u3001\u533A\u57DF\u6982\u7387\u4E0E\u4E09\u6863\u4EA7\u51FA\u9A6C\u4E0A\u5C31\u6765\u3002" })
          ] }) }) : null
        ]
      }
    ) : null
  ] });
}
function FishingShellHead({ onBack }) {
  return /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-fishing-head", children: [
    /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
      "button",
      {
        type: "button",
        className: "pp-fishing-back",
        "data-guide-home": "true",
        "aria-label": "\u8FD4\u56DE\u653B\u7565",
        onClick: onBack,
        children: "\u2190"
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-fishing-heading", children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("h2", { className: "pp-fishing-title", children: "\u9493\u9C7C\u5927\u5E08" }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { className: "pp-fishing-sub", children: "\u89E3\u9501 \xB7 \u9C7C\u70B9 \xB7 \u6E14\u573A \xB7 \u6536\u76CA\uFF0C\u4E00\u9875\u770B\u5B8C" })
    ] })
  ] });
}
function MoneyShell({ onBack, children }) {
  return /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-money-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(MoneyStyles, {}),
    /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-money-head", "data-money-head": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(MoneyBackButton, { onBack }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-money-heading", children: [
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("h2", { className: "pp-money-title", children: "\u8D5A\u5927\u94B1" }),
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { className: "pp-money-sub", children: "\u5148\u505A\u6BCF\u5929\u6709\u4E0A\u9650\u7684\uFF0C\u518D\u586B\u6EE1\u96F6\u788E\u65F6\u95F4\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { className: "pp-money-coin", children: "\u788E\u94B1" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { className: "pp-money-scroll pp-money-scroll-center", children })
  ] });
}
function StarseaShell({ onBack, children }) {
  return /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-starsea-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(StarseaStyles, {}),
    /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-starsea-head", "data-starsea-head": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(StarseaBackButton, { onBack }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "pp-starsea-heading", children: [
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("h2", { className: "pp-starsea-title", children: "\u661F\u6D77\u65C5\u884C" }),
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { className: "pp-starsea-sub", children: "\u767B\u5C9B\u72B6\u6001\u3001\u4E09\u6863\u4EA7\u51FA\u4E0E\u51FA\u884C\u6E05\u5355\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { className: "pp-starsea-head-chip", children: "\u661F\u6D77" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { className: "pp-starsea-scroll pp-starsea-scroll-center", children })
  ] });
}

// src/client/views/MarketView.tsx
var import_react13 = require("react");

// src/client/market-api.ts
var CLIENT_ERROR_KINDS = /* @__PURE__ */ new Set([
  "auth",
  "invalid",
  "not-found",
  "conflict",
  "unavailable",
  "server"
]);
var AUTH_REASONS = /* @__PURE__ */ new Set(["unbound", "incomplete", "expired"]);
function isRecord3(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function buildUrl(base, path, params, refresh) {
  const query = [];
  for (const [key, value] of params) {
    if (value === void 0) continue;
    query.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
  }
  if (refresh) query.push("refresh=1");
  const suffix = query.length > 0 ? `?${query.join("&")}` : "";
  return `${base}/haoxingyou/${path}${suffix}`;
}
function defaultMessage(kind, status) {
  switch (kind) {
    case "auth":
      return "\u7ED1\u5B9A\u4FE1\u606F\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u7ED1\u5B9A";
    case "invalid":
      return "\u8BF7\u6C42\u53C2\u6570\u6709\u8BEF";
    case "not-found":
      return "\u672A\u627E\u5230\u8BF7\u6C42\u7684\u6570\u636E";
    case "conflict":
      return "\u6570\u636E\u5DF2\u53D1\u751F\u53D8\u5316\uFF0C\u8BF7\u5237\u65B0\u540E\u91CD\u8BD5";
    case "unavailable":
      return "\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5";
    case "server":
      return `\u8BF7\u6C42\u5931\u8D25\uFF08${status}\uFF09`;
  }
}
function kindFromStatus(status) {
  switch (status) {
    case 401:
      return "auth";
    case 400:
      return "invalid";
    case 404:
      return "not-found";
    case 409:
      return "conflict";
    case 503:
      return "unavailable";
    default:
      return "server";
  }
}
function withAuthFields(error, raw) {
  if (error.kind !== "auth") return;
  error.needsBinding = true;
  if (typeof raw.reason === "string" && AUTH_REASONS.has(raw.reason)) {
    error.reason = raw.reason;
  }
}
function statusError(status) {
  const kind = kindFromStatus(status);
  const error = { kind, message: defaultMessage(kind, status) };
  withAuthFields(error, {});
  return error;
}
function networkError() {
  return { kind: "unavailable", message: "\u7F51\u7EDC\u8BF7\u6C42\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5" };
}
function envelopeError(raw, status) {
  const kind = typeof raw.kind === "string" && CLIENT_ERROR_KINDS.has(raw.kind) ? raw.kind : "server";
  const message = typeof raw.message === "string" && raw.message.trim().length > 0 ? raw.message : defaultMessage(kind, status);
  const error = { kind, message };
  withAuthFields(error, raw);
  return error;
}
function isFallbackError(error) {
  return error.kind === "auth" || error.kind === "unavailable" || error.kind === "server";
}
function warningFromError(error) {
  const warning = {
    kind: error.kind,
    message: error.message
  };
  if (error.kind === "auth") {
    warning.needsBinding = true;
    if (error.reason !== void 0) warning.reason = error.reason;
  }
  return warning;
}
function createMarketApiClient(options = {}) {
  const fetchImpl = options.fetchImpl ?? (typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : void 0);
  const base = (options.baseUrl ?? "/petit-planet/api").replace(/\/+$/, "");
  const cache = /* @__PURE__ */ new Map();
  async function request(url, init) {
    if (fetchImpl === void 0) {
      return { ok: false, error: networkError(), status: 0 };
    }
    let response;
    try {
      response = await fetchImpl(url, init);
    } catch {
      return { ok: false, error: networkError(), status: 0 };
    }
    const status = typeof response.status === "number" ? response.status : 200;
    const httpOk = typeof response.ok === "boolean" ? response.ok : status >= 200 && status < 300;
    let body;
    let parsed = false;
    try {
      body = await response.json();
      parsed = true;
    } catch {
      parsed = false;
    }
    if (!httpOk) {
      if (parsed && isRecord3(body) && isRecord3(body.error)) {
        return { ok: false, error: envelopeError(body.error, status), status };
      }
      return { ok: false, error: statusError(status), status };
    }
    if (!parsed) {
      return { ok: false, error: statusError(status), status };
    }
    if (isRecord3(body) && body.ok === false) {
      if (isRecord3(body.error)) {
        return { ok: false, error: envelopeError(body.error, status), status };
      }
      return { ok: false, error: statusError(status), status };
    }
    if (!isRecord3(body) || body.ok !== true) {
      return { ok: false, error: statusError(status), status };
    }
    return { ok: true, body, status };
  }
  function get(path, params, refresh) {
    return request(buildUrl(base, path, params, refresh), {
      credentials: "same-origin"
    });
  }
  function post(path, payload) {
    return request(`${base}/haoxingyou/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      credentials: "same-origin"
    });
  }
  function errorLogFields(op, kind, status) {
    return { op, kind, status: status > 0 ? status : void 0 };
  }
  async function readWithCache(op, refresh, cacheKey, logKey, run, extract) {
    const started = Date.now();
    const outcome = await run();
    const ms = Math.max(0, Date.now() - started);
    if (outcome.ok) {
      const data = extract(outcome.body);
      if (data !== null) {
        cache.set(cacheKey, { op, logKey, data });
        writeClientLog("info", "market.client.cache", {
          op,
          key: logKey,
          result: "store"
        });
        writeClientLog("info", "market.client.request", {
          op,
          refresh,
          outcome: "ok",
          ms,
          fromCache: false
        });
        return { ok: true, data, fromCache: false };
      }
    }
    const error = outcome.ok ? statusError(outcome.status) : outcome.error;
    writeClientLog("warn", "market.client.error", errorLogFields(op, error.kind, outcome.status));
    if (isFallbackError(error)) {
      const cached = cache.get(cacheKey);
      if (cached !== void 0) {
        writeClientLog("info", "market.client.cache", {
          op,
          key: logKey,
          result: "hit"
        });
        writeClientLog("warn", "market.client.cache", {
          op,
          key: logKey,
          result: "fallback"
        });
        const warnings = Array.isArray(cached.data.meta.warnings) ? cached.data.meta.warnings : [];
        const staleData = {
          ...cached.data,
          meta: {
            ...cached.data.meta,
            stale: true,
            warnings: [...warnings, warningFromError(error)]
          }
        };
        writeClientLog("warn", "market.client.request", {
          op,
          refresh,
          outcome: "stale",
          ms,
          fromCache: true
        });
        return { ok: true, data: staleData, fromCache: true };
      }
    }
    writeClientLog("warn", "market.client.request", {
      op,
      refresh,
      outcome: "error",
      ms,
      fromCache: false
    });
    return { ok: false, error };
  }
  async function runWrite(op, run, extract) {
    const started = Date.now();
    const outcome = await run();
    const ms = Math.max(0, Date.now() - started);
    if (outcome.ok) {
      const data = extract(outcome.body);
      if (data !== null) {
        writeClientLog("info", "market.client.request", {
          op,
          outcome: "ok",
          ms,
          fromCache: false
        });
        return { ok: true, data, fromCache: false };
      }
    }
    const error = outcome.ok ? statusError(outcome.status) : outcome.error;
    writeClientLog("warn", "market.client.error", errorLogFields(op, error.kind, outcome.status));
    writeClientLog("warn", "market.client.request", {
      op,
      outcome: "error",
      ms,
      fromCache: false
    });
    return { ok: false, error };
  }
  function validHome(data) {
    return isRecord3(data) && isRecord3(data.meta) ? data : null;
  }
  function validList(data) {
    return isRecord3(data) && isRecord3(data.meta) ? data : null;
  }
  function validOptions(data) {
    return isRecord3(data) && isRecord3(data.meta) ? data : null;
  }
  function validPreview(data) {
    if (!isRecord3(data) || typeof data.planId !== "string" || typeof data.expiresAt !== "string" || data.shareSanha !== true || !Array.isArray(data.targets) || !Array.isArray(data.skipped) || !Array.isArray(data.warnings)) {
      return null;
    }
    return data;
  }
  function readHome(refresh) {
    return readWithCache(
      "home",
      refresh,
      "home",
      "home",
      () => get("home", [], refresh),
      (body) => validHome(body.home)
    );
  }
  function readList(opts) {
    const refresh = opts.refresh === true;
    const filterItemId = opts.filterItemId ?? 0;
    const logKey = `list:${opts.type}:${filterItemId}`;
    return readWithCache(
      "list",
      refresh,
      JSON.stringify(["list", opts.type, filterItemId]),
      logKey,
      () => get(
        "list",
        [
          ["type", String(opts.type)],
          ["filterItemId", String(filterItemId)]
        ],
        refresh
      ),
      (body) => validList(body.list)
    );
  }
  function readOptions(opts) {
    const refresh = opts.refresh === true;
    const query = opts.query ?? "";
    const offset = opts.offset ?? 0;
    const logKey = `options:${opts.type}:${offset}:hasQuery=${query.length > 0}`;
    return readWithCache(
      "options",
      refresh,
      JSON.stringify(["options", opts.type, query, offset]),
      logKey,
      () => get(
        "options",
        [
          ["type", String(opts.type)],
          ["q", query],
          ["offset", String(offset)]
        ],
        refresh
      ),
      (body) => validOptions(body.options)
    );
  }
  function previewPublish() {
    return runWrite(
      "preview",
      () => post("publish/preview", {}),
      (body) => validPreview(body.preview)
    );
  }
  function publish(input) {
    return runWrite(
      "publish",
      () => post("publish", {
        planId: input.planId,
        targets: input.targets
      }),
      (body) => Array.isArray(body.results) ? { results: body.results } : null
    );
  }
  return {
    home(opts = {}) {
      return readHome(opts.refresh === true);
    },
    list(opts) {
      return readList(opts);
    },
    options(opts) {
      return readOptions(opts);
    },
    previewPublish,
    publish,
    invalidate() {
      for (const entry of cache.values()) {
        writeClientLog("info", "market.client.cache", {
          op: entry.op,
          key: entry.logKey,
          result: "clear"
        });
      }
      cache.clear();
    }
  };
}

// src/client/views/HaoxingyouMarketView.tsx
var import_react11 = require("react");

// src/client/views/haoxingyou-format.ts
var LIST_PAGE_SIZE = 10;
var AUTH_REASON_TEXT = {
  unbound: "\u7ED1\u5B9A\u7C73\u6E38\u793E\u8D26\u53F7\u540E\u67E5\u770B",
  incomplete: "\u5F53\u524D\u7ED1\u5B9A\u4E0D\u542B\u597D\u661F\u53CB\u5E02\u96C6\u51ED\u8BC1\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801",
  expired: "\u767B\u5F55\u6001\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801"
};
function authReasonText(reason) {
  return AUTH_REASON_TEXT[reason ?? "unbound"];
}
function initialHomeState(seed) {
  const data = seed?.data ?? null;
  const stale = seed?.stale ?? (data ? data.meta.stale : false);
  const status = seed?.status ?? (data ? stale ? "stale" : "ready" : "idle");
  return {
    status,
    data,
    error: seed?.error ?? null,
    stale,
    loading: seed?.loading ?? false,
    refreshing: seed?.refreshing ?? false,
    receivedAt: seed?.receivedAt ?? 0
  };
}
function createBoardState(seed) {
  const list = seed?.list ?? null;
  const options = seed?.options ?? null;
  const listStale = seed?.listStale ?? (list ? list.meta.stale : false);
  const optionsStale = seed?.optionsStale ?? (options ? options.meta.stale : false);
  const listStatus = seed?.listStatus ?? (list ? listStale ? "stale" : "ready" : "idle");
  const optionsStatus = seed?.optionsStatus ?? (options ? optionsStale ? "stale" : "ready" : "idle");
  const optionsNextOffset = seed?.optionsNextOffset ?? (options ? options.hasMore ? options.offset : null : null);
  return {
    listStatus,
    list,
    listError: seed?.listError ?? null,
    listStale,
    listPage: seed?.listPage ?? 0,
    listFetchedAt: seed?.listFetchedAt ?? (list ? list.meta.fetchedAt : null),
    optionsStatus,
    options,
    optionsError: seed?.optionsError ?? null,
    optionsStale,
    optionsFetchedAt: seed?.optionsFetchedAt ?? (options ? options.meta.fetchedAt : null),
    optionsQuery: seed?.optionsQuery ?? "",
    optionsQueryDraft: seed?.optionsQueryDraft ?? "",
    optionsOffset: seed?.optionsOffset ?? 0,
    optionsPage: seed?.optionsPage ?? 0,
    optionsHistory: seed?.optionsHistory ? [...seed.optionsHistory] : [],
    optionsNextOffset,
    filterItemId: seed?.filterItemId ?? null,
    filterName: seed?.filterName ?? null
  };
}
function initialAuthState(seed) {
  return {
    shown: seed?.shown ?? false,
    reason: seed?.reason ?? null,
    message: seed?.message ?? null,
    hasStale: seed?.hasStale ?? false
  };
}
function initialPublishState(seed) {
  const open = seed?.open ?? false;
  return {
    open,
    status: seed?.status ?? (open ? "loading" : "closed"),
    preview: seed?.preview ?? null,
    previewError: seed?.previewError ?? null,
    selectedTargets: seed?.selectedTargets ? [...seed.selectedTargets] : [],
    results: seed?.results ? [...seed.results] : [],
    publishError: seed?.publishError ?? null,
    retryTargets: seed?.retryTargets ? [...seed.retryTargets] : null,
    publishing: seed?.publishing ?? false
  };
}
function initialHaoxingyouState(seed = {}) {
  return {
    home: initialHomeState(seed.home),
    boards: {
      Crop: createBoardState(seed.boards?.Crop),
      Seed: createBoardState(seed.boards?.Seed)
    },
    shop: createBoardState(seed.shop),
    marketSegment: seed.marketSegment ?? "Crop",
    auth: initialAuthState(seed.auth),
    lastSuccessAt: seed.lastSuccessAt ?? seed.home?.data?.meta.fetchedAt ?? null,
    copy: { outcome: seed.copy?.outcome ?? "idle" },
    publish: initialPublishState(seed.publish),
    imageFallback: seed.imageFallback ? { ...seed.imageFallback } : {},
    requests: seed.requests ? { ...seed.requests } : {}
  };
}
function formatBeijingTime(iso) {
  if (!iso) return "\u2014";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "\u2014";
  const shifted = new Date(ms + 8 * 60 * 60 * 1e3);
  const pad = (value) => String(value).padStart(2, "0");
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())} ${pad(
    shifted.getUTCHours()
  )}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}`;
}
function formatRemainSeconds(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  if (total <= 0) return "\u5373\u5C06\u5237\u65B0";
  if (total >= 3600) {
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor(total % 3600 / 60);
    return `${hours}\u5C0F\u65F6${minutes}\u5206`;
  }
  if (total >= 60) {
    const minutes = Math.floor(total / 60);
    return `${minutes}\u5206${total % 60}\u79D2`;
  }
  return `${total}\u79D2`;
}
function countdownRemaining(countdown, fallbackIso, nowMs) {
  if (!countdown) return 0;
  const remain = Math.max(0, Math.floor(countdown.remainSeconds ?? 0));
  const anchor = Date.parse(countdown.serverTime ?? fallbackIso ?? "");
  if (!Number.isFinite(anchor)) return remain;
  const elapsed = Math.max(0, Math.floor((nowMs - anchor) / 1e3));
  return Math.max(0, remain - elapsed);
}
function pageCount(total, size = LIST_PAGE_SIZE) {
  return Math.max(1, Math.ceil(Math.max(0, total) / Math.max(1, size)));
}
function pageEntries(entries, page, size = LIST_PAGE_SIZE) {
  const safePage = Math.min(Math.max(0, Math.floor(page)), pageCount(entries.length, size) - 1);
  return entries.slice(safePage * size, safePage * size + size);
}
function clampListPage(total, page) {
  return Math.min(Math.max(0, Math.floor(page)), pageCount(total) - 1);
}
function resolveOptionsPage(board, direction) {
  if (direction === "next") {
    if (board.optionsNextOffset == null) return null;
    return {
      offset: board.optionsNextOffset,
      page: board.optionsPage + 1,
      history: [...board.optionsHistory, board.optionsOffset]
    };
  }
  if (board.optionsHistory.length === 0) return null;
  return {
    offset: board.optionsHistory[board.optionsHistory.length - 1],
    page: Math.max(0, board.optionsPage - 1),
    history: board.optionsHistory.slice(0, -1)
  };
}
function availableTargetIds(preview) {
  if (!preview) return [];
  return preview.targets.filter((target) => target.available).map((target) => target.id);
}
function retryableResultIds(results) {
  return results.filter((result) => result.status === "failed" || result.status === "unknown").map((result) => result.id);
}
function resultsStatusSummary(results) {
  const counts = { success: 0, failed: 0, unknown: 0 };
  for (const result of results) {
    if (result.status === "success" || result.status === "failed" || result.status === "unknown") {
      counts[result.status] += 1;
    }
  }
  return ["success", "failed", "unknown"].filter((status) => counts[status] > 0).map((status) => `${status}:${counts[status]}`).join(",");
}
function publishResultOutcome(results) {
  const success = results.filter((result) => result.status === "success").length;
  if (success === results.length && results.length > 0) return "ok";
  if (success > 0) return "partial";
  return "failed";
}
function mergePublishResults(existing, incoming, preview) {
  const byId = /* @__PURE__ */ new Map();
  for (const result of existing) byId.set(result.id, result);
  for (const result of incoming) byId.set(result.id, result);
  const ordered = [];
  const seen = /* @__PURE__ */ new Set();
  for (const target of preview?.targets ?? []) {
    const result = byId.get(target.id);
    if (result && !seen.has(result.id)) {
      ordered.push(result);
      seen.add(result.id);
    }
  }
  for (const result of existing) {
    if (!seen.has(result.id)) {
      ordered.push(byId.get(result.id) ?? result);
      seen.add(result.id);
    }
  }
  for (const result of incoming) {
    const merged = byId.get(result.id);
    if (merged && !seen.has(result.id)) {
      ordered.push(merged);
      seen.add(result.id);
    }
  }
  return ordered;
}
function findAuthWarning(meta) {
  if (!meta) return null;
  return meta.warnings.find((warning) => warning.kind === "auth") ?? null;
}
function errorInfo(error) {
  return {
    kind: error.kind,
    message: error.message,
    ...error.reason ? { reason: error.reason } : {},
    ...error.needsBinding ? { needsBinding: true } : {}
  };
}
function skippedTypeText(type) {
  if (type === "crop") return "\u4F5C\u7269";
  if (type === "seed") return "\u79CD\u5B50";
  return "\u5546\u54C1";
}
function hasAnyData(state2) {
  if (state2.home.data) return true;
  return Boolean(
    state2.boards.Crop.list || state2.boards.Crop.options || state2.boards.Seed.list || state2.boards.Seed.options || state2.shop.list || state2.shop.options
  );
}
function boardOf(state2, segment) {
  if (segment === "Crop") return state2.boards.Crop;
  if (segment === "Seed") return state2.boards.Seed;
  return state2.shop;
}
function setBoard(state2, segment, board) {
  if (segment === "Crop") state2.boards.Crop = board;
  else if (segment === "Seed") state2.boards.Seed = board;
  else state2.shop = board;
}
function cloneState(state2) {
  return {
    ...state2,
    home: { ...state2.home },
    boards: { Crop: { ...state2.boards.Crop }, Seed: { ...state2.boards.Seed } },
    shop: { ...state2.shop },
    auth: { ...state2.auth },
    copy: { ...state2.copy },
    publish: { ...state2.publish },
    imageFallback: { ...state2.imageFallback },
    requests: { ...state2.requests }
  };
}
function showAuth(next, reason, message) {
  next.auth = {
    shown: true,
    reason,
    message,
    hasStale: hasAnyData(next)
  };
}
function clearAuth(next) {
  next.auth = initialAuthState();
}
function parseTarget(target) {
  if (target === "home") return { kind: "home" };
  const [kind, segment] = target.split(":");
  return { kind, segment };
}
function failAuth(next, error, closePublish = false) {
  if (closePublish) {
    next.publish = initialPublishState();
    delete next.requests.publish;
    delete next.requests.preview;
  }
  showAuth(next, error.reason ?? "unbound", error.message);
}
function reduceHaoxingyou(state2, action) {
  const next = cloneState(state2);
  switch (action.type) {
    case "load/start": {
      next.requests[action.target] = action.reqId;
      const { kind, segment } = parseTarget(action.target);
      if (kind === "home") {
        next.home.loading = true;
        next.home.refreshing = action.refresh === true;
        if (!next.home.data) next.home.status = "loading";
        return next;
      }
      const board = { ...boardOf(next, segment) };
      if (kind === "list") {
        board.listStatus = "loading";
        board.listError = null;
      } else {
        board.optionsStatus = "loading";
        board.optionsError = null;
      }
      setBoard(next, segment, board);
      return next;
    }
    case "load/result": {
      const { kind, segment } = parseTarget(action.target);
      if (next.requests[action.target] !== action.reqId) return state2;
      if (kind === "home") {
        next.home.loading = false;
        next.home.refreshing = false;
        const result = action.result;
        if (result.ok) {
          const data = result.data;
          const stale = result.fromCache || data.meta.stale;
          next.home.data = data;
          next.home.error = null;
          next.home.stale = stale;
          next.home.status = stale ? "stale" : "ready";
          next.home.receivedAt = action.at;
          if (data.meta.fetchedAt) next.lastSuccessAt = data.meta.fetchedAt;
          const warning = findAuthWarning(data.meta);
          if (warning) {
            showAuth(next, warning.reason ?? "unbound", warning.message);
          } else if (!stale) {
            clearAuth(next);
          }
        } else {
          const error = result.error;
          next.home.error = errorInfo(error);
          next.home.stale = next.home.data != null;
          next.home.status = next.home.data ? "stale" : "error";
          if (error.kind === "auth") failAuth(next, error);
        }
        return next;
      }
      const seg = segment;
      const board = { ...boardOf(next, seg) };
      if (kind === "list") {
        const result = action.result;
        if (result.ok) {
          const data = result.data;
          const stale = result.fromCache || data.meta.stale;
          board.list = data;
          board.listError = null;
          board.listStale = stale;
          board.listStatus = stale ? "stale" : "ready";
          board.listFetchedAt = data.meta.fetchedAt || null;
          board.listPage = clampListPage(data.entries.length, board.listPage);
          const warning = findAuthWarning(data.meta);
          if (warning) showAuth(next, warning.reason ?? "unbound", warning.message);
          else if (!stale) clearAuth(next);
        } else {
          const error = result.error;
          board.listError = errorInfo(error);
          board.listStale = board.list != null;
          board.listStatus = board.list ? "stale" : "error";
          setBoard(next, seg, board);
          if (error.kind === "auth") failAuth(next, error);
          return next;
        }
      } else {
        const result = action.result;
        if (result.ok) {
          const data = result.data;
          const stale = result.fromCache || data.meta.stale;
          board.options = data;
          board.optionsError = null;
          board.optionsStale = stale;
          board.optionsStatus = stale ? "stale" : "ready";
          board.optionsFetchedAt = data.meta.fetchedAt || null;
          board.optionsNextOffset = data.hasMore ? data.offset : null;
          const warning = findAuthWarning(data.meta);
          if (warning) showAuth(next, warning.reason ?? "unbound", warning.message);
          else if (!stale) clearAuth(next);
        } else {
          const error = result.error;
          board.optionsError = errorInfo(error);
          board.optionsStale = board.options != null;
          board.optionsStatus = board.options ? "stale" : "error";
          setBoard(next, seg, board);
          if (error.kind === "auth") failAuth(next, error);
          return next;
        }
      }
      setBoard(next, seg, board);
      return next;
    }
    case "segment/select": {
      next.marketSegment = action.segment;
      return next;
    }
    case "filter/query-draft": {
      const board = { ...boardOf(next, action.segment) };
      board.optionsQueryDraft = action.draft;
      setBoard(next, action.segment, board);
      return next;
    }
    case "filter/query-submit": {
      const board = { ...boardOf(next, action.segment) };
      const query = action.query.trim();
      board.optionsQuery = query;
      board.optionsQueryDraft = query;
      board.optionsOffset = 0;
      board.optionsPage = 0;
      board.optionsHistory = [];
      board.optionsNextOffset = null;
      board.options = null;
      board.optionsError = null;
      board.optionsStale = false;
      board.optionsStatus = "idle";
      setBoard(next, action.segment, board);
      return next;
    }
    case "filter/query-clear": {
      const board = { ...boardOf(next, action.segment) };
      board.optionsQuery = "";
      board.optionsQueryDraft = "";
      board.optionsOffset = 0;
      board.optionsPage = 0;
      board.optionsHistory = [];
      board.optionsNextOffset = null;
      board.options = null;
      board.optionsError = null;
      board.optionsStale = false;
      board.optionsStatus = "idle";
      setBoard(next, action.segment, board);
      return next;
    }
    case "filter/item": {
      const board = { ...boardOf(next, action.segment) };
      board.filterItemId = action.itemId;
      board.filterName = action.name;
      board.listPage = 0;
      setBoard(next, action.segment, board);
      return next;
    }
    case "filter/item-clear": {
      const board = { ...boardOf(next, action.segment) };
      board.filterItemId = null;
      board.filterName = null;
      board.listPage = 0;
      setBoard(next, action.segment, board);
      return next;
    }
    case "board/list-page": {
      const board = { ...boardOf(next, action.segment) };
      board.listPage = board.list ? clampListPage(board.list.entries.length, action.page) : Math.max(0, action.page);
      setBoard(next, action.segment, board);
      return next;
    }
    case "options/page": {
      const board = { ...boardOf(next, action.segment) };
      const plan = resolveOptionsPage(board, action.direction);
      if (!plan) return state2;
      board.optionsOffset = plan.offset;
      board.optionsPage = plan.page;
      board.optionsHistory = plan.history;
      board.optionsNextOffset = null;
      setBoard(next, action.segment, board);
      return next;
    }
    case "copy/result": {
      next.copy.outcome = action.outcome;
      return next;
    }
    case "image/error": {
      next.imageFallback[action.key] = true;
      return next;
    }
    case "preview/start": {
      next.requests.preview = action.reqId;
      const publish = next.publish;
      publish.open = true;
      publish.status = "loading";
      publish.previewError = null;
      publish.publishError = null;
      publish.publishing = false;
      publish.retryTargets = null;
      if (action.reset) {
        publish.preview = null;
        publish.selectedTargets = [];
        publish.results = [];
      }
      return next;
    }
    case "preview/result": {
      if (next.requests.preview !== action.reqId) return state2;
      if (!next.publish.open || next.publish.status !== "loading") return state2;
      const publish = next.publish;
      if (action.result.ok) {
        const preview = action.result.data;
        publish.preview = preview;
        publish.previewError = null;
        publish.publishError = null;
        publish.results = [];
        publish.retryTargets = null;
        publish.selectedTargets = availableTargetIds(preview);
        publish.status = "preview";
        publish.publishing = false;
      } else {
        const error = action.result.error;
        if (error.kind === "auth") {
          failAuth(next, error, true);
          return next;
        }
        publish.status = "preview-error";
        publish.previewError = errorInfo(error);
        publish.publishing = false;
      }
      return next;
    }
    case "publish/toggle-target": {
      const publish = next.publish;
      if (!publish.preview || publish.status !== "preview" || publish.publishing) return state2;
      const target = publish.preview.targets.find((item) => item.id === action.target);
      if (!target || !target.available) return state2;
      const set = new Set(publish.selectedTargets);
      if (set.has(action.target)) set.delete(action.target);
      else set.add(action.target);
      publish.selectedTargets = availableTargetIds(publish.preview).filter((id) => set.has(id));
      return next;
    }
    case "publish/start": {
      const publish = next.publish;
      if (!publish.preview || publish.status !== "preview" && publish.status !== "results") return state2;
      const available = new Set(availableTargetIds(publish.preview));
      const targets = [];
      for (const id of action.targets) {
        if (available.has(id) && !targets.includes(id)) targets.push(id);
      }
      if (targets.length === 0) return state2;
      next.requests.publish = action.reqId;
      publish.status = "publishing";
      publish.publishing = true;
      publish.publishError = null;
      publish.retryTargets = action.retry ? [...targets] : null;
      return next;
    }
    case "publish/result": {
      if (next.requests.publish !== action.reqId) return state2;
      const publish = next.publish;
      if (publish.status !== "publishing") return state2;
      if (action.result.ok) {
        publish.results = mergePublishResults(publish.results, action.result.data.results, publish.preview);
        publish.status = "results";
        publish.publishing = false;
        publish.publishError = null;
        publish.retryTargets = null;
        publish.open = true;
      } else {
        const error = action.result.error;
        publish.publishing = false;
        if (error.kind === "auth") {
          failAuth(next, error, true);
          return next;
        }
        publish.publishError = errorInfo(error);
        publish.status = "error";
        publish.open = true;
      }
      return next;
    }
    case "publish/close": {
      next.publish = initialPublishState();
      delete next.requests.publish;
      delete next.requests.preview;
      return next;
    }
    default:
      return state2;
  }
}

// src/client/views/haoxingyou-styles.tsx
var import_jsx_runtime18 = require("react/jsx-runtime");
var HAOXINGYOU_CSS = `
.pp-hx-root{position:relative;display:flex;flex-direction:column;gap:10px;min-width:0;width:100%;color:${C.cream};
  font-size:12px;line-height:1.55;overflow-wrap:anywhere;}
.pp-hx-root *{box-sizing:border-box;min-width:0;}
.pp-hx-head{display:flex;flex-wrap:wrap;gap:6px;align-items:flex-start;justify-content:space-between;}
.pp-hx-head h2{margin:0;font-size:15px;color:${C.gold};}
.pp-hx-head h3,.pp-hx-head h4{margin:0;font-size:13px;color:${C.gold};}
.pp-hx-muted{color:${C.goldDeep};font-size:11px;}
.pp-hx-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.pp-hx-between{justify-content:space-between;}
.pp-hx-col{display:flex;flex-direction:column;gap:8px;}
.pp-hx-card{background:rgba(255,253,246,.06);border:1px solid rgba(245,200,75,.25);border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;}
.pp-hx-block{border-top:1px dashed rgba(245,200,75,.25);padding-top:6px;display:flex;flex-direction:column;gap:6px;}
.pp-hx-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:6px;}
.pp-hx-item{display:flex;gap:6px;align-items:center;padding:4px 6px;border-radius:8px;background:rgba(27,43,74,.55);}
.pp-hx-item-body{display:flex;flex-direction:column;gap:2px;min-width:0;}
.pp-hx-thumb{width:28px;height:28px;object-fit:cover;border-radius:6px;background:${C.nightSoft};flex:none;display:inline-flex;align-items:center;justify-content:center;font-size:10px;color:${C.goldDeep};}
.pp-hx-btn{appearance:none;border:1px solid rgba(245,200,75,.4);border-radius:8px;background:rgba(27,43,74,.75);color:${C.cream};font-size:12px;padding:4px 9px;cursor:pointer;}
.pp-hx-btn:hover:not([disabled]){background:rgba(85,106,208,.35);}
.pp-hx-btn[disabled]{opacity:.45;cursor:not-allowed;}
.pp-hx-btn-primary{background:${C.gold};color:${C.night};border-color:${C.gold};font-weight:600;}
.pp-hx-btn-primary:hover:not([disabled]){background:${C.goldDeep};}
.pp-hx-tabs{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.pp-hx-tabs [role="tab"]{appearance:none;border:1px solid rgba(245,200,75,.35);border-radius:999px;background:rgba(27,43,74,.75);color:${C.cream};font-size:12px;padding:4px 10px;cursor:pointer;}
.pp-hx-tabs [role="tab"][aria-selected="true"]{background:${C.gold};color:${C.night};font-weight:600;}
.pp-hx-input{flex:1 1 120px;min-width:0;border:1px solid rgba(245,200,75,.35);border-radius:8px;background:rgba(18,35,60,.8);color:${C.cream};padding:4px 8px;font-size:12px;}
.pp-hx-chip{appearance:none;border:1px solid rgba(245,200,75,.3);border-radius:999px;background:rgba(27,43,74,.65);color:${C.cream};font-size:11px;padding:3px 9px;cursor:pointer;}
.pp-hx-chip[aria-pressed="true"]{background:${C.gold};color:${C.night};font-weight:600;}
.pp-hx-list{display:flex;flex-direction:column;gap:6px;}
.pp-hx-entry{border:1px solid rgba(245,200,75,.22);border-radius:10px;padding:6px 8px;display:flex;flex-direction:column;gap:4px;background:rgba(27,43,74,.45);}
.pp-hx-price{color:${C.gold};font-weight:600;}
.pp-hx-code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;background:rgba(18,35,60,.9);border:1px dashed rgba(143,211,232,.45);border-radius:6px;padding:2px 6px;letter-spacing:.06em;}
.pp-hx-badge{border-radius:999px;padding:1px 8px;font-size:11px;border:1px solid rgba(245,200,75,.45);color:${C.gold};background:rgba(245,200,75,.1);}
.pp-hx-badge-ok{border-color:rgba(143,211,232,.55);color:${C.sky};background:rgba(143,211,232,.1);}
.pp-hx-badge-warn{border-color:rgba(225,98,74,.6);color:#FFD1C7;background:rgba(225,98,74,.14);}
.pp-hx-error{color:#FFD1C7;background:rgba(225,98,74,.12);border:1px solid rgba(225,98,74,.4);border-radius:8px;padding:6px 8px;}
.pp-hx-stale{color:${C.gold};background:rgba(245,200,75,.12);border:1px solid rgba(245,200,75,.4);border-radius:8px;padding:4px 8px;font-size:11px;}
.pp-hx-auth{color:${C.ink};background:${C.cream};border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;}
.pp-hx-auth .pp-hx-btn{color:${C.ink};background:${C.paper};border-color:${C.brown};}
.pp-hx-empty{color:${C.goldDeep};padding:6px 0;}
.pp-hx-modal{position:fixed;inset:0;z-index:30;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;background:rgba(8,14,24,.72);}
.pp-hx-dialog{width:100%;max-width:560px;background:${C.nightSoft};border:1px solid rgba(245,200,75,.4);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;color:${C.cream};box-shadow:0 18px 40px rgba(0,0,0,.45);}
.pp-hx-target{display:flex;flex-wrap:wrap;gap:6px;align-items:center;border:1px solid rgba(245,200,75,.22);border-radius:8px;padding:6px 8px;}
.pp-hx-result{border:1px solid rgba(245,200,75,.22);border-radius:8px;padding:6px 8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.pp-hx-feedback{font-size:11px;color:${C.sky};}
@media (max-width:560px){
  .pp-hx-grid{grid-template-columns:1fr;}
  .pp-hx-head{flex-direction:column;align-items:stretch;}
  .pp-hx-dialog{padding:9px;}
  .pp-hx-modal{padding:8px;}
}
`;
function HaoxingyouStyles() {
  return /* @__PURE__ */ (0, import_jsx_runtime18.jsx)("style", { children: HAOXINGYOU_CSS });
}

// src/client/views/HaoxingyouMarketView.tsx
var import_jsx_runtime19 = require("react/jsx-runtime");
var SEGMENTS = [
  { key: "Crop", label: "\u4F5C\u7269" },
  { key: "Seed", label: "\u79CD\u5B50" }
];
function segmentTitle(segment) {
  if (segment === "Crop") return "\u4F5C\u7269";
  if (segment === "Seed") return "\u79CD\u5B50";
  return "\u683C\u8FDE\u5546\u5E97\u5546\u54C1";
}
function logLoadResult(section, result) {
  if (result.ok) {
    const meta = result.data.meta;
    const stale = result.fromCache || meta?.stale === true;
    writeClientLog(stale ? "warn" : "info", "market.view.load", { section, outcome: stale ? "stale" : "ok" });
  } else {
    writeClientLog("warn", "market.view.load", { section, outcome: "error", kind: result.error.kind });
  }
}
function logRefresh(section, outcome) {
  writeClientLog(outcome === "error" ? "warn" : "info", "market.view.refresh", { section, outcome });
}
function failureResult(error) {
  return {
    ok: false,
    error: {
      kind: "server",
      message: error instanceof Error ? error.message : "\u8BF7\u6C42\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5"
    }
  };
}
function logFilter(segment, kind, hasValue) {
  writeClientLog("info", "market.view.filter", { segment, kind, hasValue });
}
async function copyTextToClipboard(text) {
  const scope = globalThis;
  try {
    const clipboard = scope.navigator?.clipboard;
    if (clipboard && typeof clipboard.writeText === "function") {
      await clipboard.writeText(text);
      return true;
    }
  } catch {
  }
  try {
    const doc = scope.document;
    if (!doc || !doc.body) return false;
    const area = doc.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "true");
    area.style.position = "fixed";
    area.style.opacity = "0";
    doc.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = typeof doc.execCommand === "function" ? doc.execCommand("copy") : false;
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  } catch {
    return false;
  }
}
function Thumb({
  url,
  alt,
  fallback,
  onError
}) {
  if (!url || fallback) {
    return /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "pp-hx-thumb", role: "img", "aria-label": `${alt}\uFF08\u6682\u65E0\u56FE\u7247\uFF09`, children: "\u65E0\u56FE" });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("img", { className: "pp-hx-thumb", src: url, alt, loading: "lazy", onError });
}
function ItemGrid({
  items,
  fallback,
  onImageError
}) {
  if (items.length === 0) return /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-empty", children: "\u6682\u65F6\u6CA1\u6709\u53EF\u5C55\u793A\u7684\u7269\u54C1" });
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("div", { className: "pp-hx-grid", children: items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-item", "data-hx-item": item.itemId, children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      Thumb,
      {
        url: item.iconUrl,
        alt: item.name,
        fallback: fallback[`item:${item.itemId}`] === true,
        onError: () => onImageError(`item:${item.itemId}`)
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-item-body", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { children: item.name }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "pp-hx-price", "data-hx-price": item.itemId, children: item.price === null ? "\u2014" : String(item.price) })
    ] })
  ] }, item.itemId)) });
}
function HomeBlock({
  blockKey,
  label,
  items,
  countdownSeconds,
  fallback,
  onImageError
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("section", { className: "pp-hx-block", "data-hx-block": blockKey, children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("h4", { children: label }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { className: "pp-hx-muted", children: [
        "\u5171 ",
        items.length,
        " \u4EF6"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { className: "pp-hx-muted", "data-hx-countdown": blockKey, children: [
        "\u8DDD\u4E0B\u6B21\u5237\u65B0 ",
        formatRemainSeconds(countdownSeconds)
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(ItemGrid, { items, fallback, onImageError })
  ] });
}
function MineSection({
  home,
  state: state2,
  nowMs,
  active,
  onRefresh,
  onPublishOpen,
  onOpenProfile,
  onCopy,
  onImageError
}) {
  const data = home.data;
  if (!data) {
    if (home.loading || home.status === "loading") {
      return /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("section", { className: "pp-hx-card", "data-hx-section": "mine", children: /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-empty", "data-hx-home-loading": "true", children: "\u6B63\u5728\u8BFB\u53D6\u6211\u7684\u5E02\u96C6\u2026" }) });
    }
    if (home.error) {
      return /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("section", { className: "pp-hx-card", "data-hx-section": "mine", children: /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-error", "data-hx-home-error": "true", children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("p", { children: [
          "\u8BFB\u53D6\u6211\u7684\u5E02\u96C6\u5931\u8D25\uFF1A",
          home.error.message
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
          "button",
          {
            type: "button",
            className: "pp-hx-btn",
            "data-hx-home-retry": "true",
            disabled: !active,
            onClick: onRefresh,
            children: "\u91CD\u8BD5"
          }
        )
      ] }) });
    }
    return /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("section", { className: "pp-hx-card", "data-hx-section": "mine", children: /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-empty", "data-hx-home-empty": "true", children: "\u5C1A\u672A\u8BFB\u53D6\u6211\u7684\u5E02\u96C6" }) });
  }
  const fallback = state2.imageFallback;
  const visitCode = data.visitCode;
  const codeUsable = visitCode.available && Boolean(visitCode.code);
  const copyOutcome = state2.copy.outcome;
  const homeStale = home.stale || home.status === "stale" || data.meta.stale;
  const cropCount = countdownRemaining(data.countdowns.crop, data.meta.fetchedAt, nowMs);
  const seedCount = countdownRemaining(data.countdowns.seed, data.meta.fetchedAt, nowMs);
  const goodsCount = countdownRemaining(data.countdowns.goods, data.meta.fetchedAt, nowMs);
  const player = data.player;
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("section", { className: "pp-hx-card pp-hx-col", "data-hx-section": "mine", children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", "data-hx-player": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
        Thumb,
        {
          url: player.avatar,
          alt: `${player.nickname}\u7684\u5934\u50CF`,
          fallback: fallback["player:avatar"] === true,
          onError: () => onImageError("player:avatar")
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("strong", { "data-hx-nickname": "true", children: player.nickname }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "pp-hx-muted", children: "\u7C73\u6E38\u793E\u73A9\u5BB6" }),
      homeStale ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "pp-hx-badge pp-hx-badge-warn", "data-hx-home-stale": "true", children: "\u53EF\u80FD\u5DF2\u8FC7\u671F" }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { className: "pp-hx-muted", "data-hx-fetched-at": "true", children: [
        "\u6570\u636E\u5237\u65B0\u4E8E ",
        formatBeijingTime(data.meta.fetchedAt),
        "\uFF08\u5317\u4EAC\u65F6\u95F4\uFF09"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
        "button",
        {
          type: "button",
          className: "pp-hx-btn",
          "data-hx-refresh": "true",
          disabled: !active || home.loading || home.refreshing,
          onClick: onRefresh,
          children: "\u5237\u65B0\u6570\u636E"
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
        "button",
        {
          type: "button",
          className: "pp-hx-btn pp-hx-btn-primary",
          "data-hx-publish-open": "true",
          disabled: !active,
          onClick: onPublishOpen,
          children: "\u4E00\u952E\u53D1\u5E03"
        }
      )
    ] }),
    home.error ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-error", "data-hx-home-error": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("p", { children: [
        "\u5237\u65B0\u5931\u8D25\uFF0C\u7EE7\u7EED\u663E\u793A\u4E0A\u6B21\u6570\u636E\uFF1A",
        home.error.message
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
        "button",
        {
          type: "button",
          className: "pp-hx-btn",
          "data-hx-home-retry": "true",
          onClick: onRefresh,
          disabled: !active,
          children: "\u91CD\u8BD5"
        }
      )
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-block", "data-hx-visit-code": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("h4", { children: "\u6211\u7684\u661F\u7A7A\u7801" }),
        codeUsable ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(import_jsx_runtime19.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("code", { className: "pp-hx-code", "data-hx-code": "true", children: visitCode.code }),
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
            "button",
            {
              type: "button",
              className: "pp-hx-btn",
              "data-hx-copy": "true",
              disabled: !active,
              onClick: () => onCopy(visitCode.code ?? ""),
              children: "\u590D\u5236\u661F\u7A7A\u7801"
            }
          ),
          copyOutcome === "ok" ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "pp-hx-feedback", "data-hx-copy-feedback": "true", children: "\u590D\u5236\u6210\u529F" }) : null,
          copyOutcome === "error" ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "pp-hx-error", "data-hx-copy-feedback": "true", children: "\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u9009\u62E9\u661F\u7A7A\u7801\u590D\u5236" }) : null
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(import_jsx_runtime19.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "pp-hx-muted", "data-hx-code-unavailable": "true", children: "\u661F\u7A7A\u7801\u6682\u4E0D\u53EF\u7528" }),
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("button", { type: "button", className: "pp-hx-btn", "data-hx-copy": "true", disabled: true, children: "\u590D\u5236\u661F\u7A7A\u7801" })
        ] })
      ] }),
      data.timezone ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { className: "pp-hx-muted", children: [
        "\u65F6\u533A\uFF1A",
        data.timezone
      ] }) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      HomeBlock,
      {
        blockKey: "crops",
        label: "\u4F5C\u7269",
        items: data.crops,
        countdownSeconds: cropCount,
        fallback,
        onImageError
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      HomeBlock,
      {
        blockKey: "seeds",
        label: "\u79CD\u5B50",
        items: data.seeds,
        countdownSeconds: seedCount,
        fallback,
        onImageError
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      HomeBlock,
      {
        blockKey: "goods",
        label: "\u683C\u8FDE\u5546\u5E97\u5546\u54C1",
        items: data.goods,
        countdownSeconds: goodsCount,
        fallback,
        onImageError
      }
    )
  ] });
}
function EntryCode({
  visitCode,
  publishId,
  active,
  onCopy
}) {
  const [feedback, setFeedback] = (0, import_react11.useState)(null);
  if (!visitCode.available || !visitCode.code) {
    return /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "pp-hx-muted", "data-hx-entry-code-unavailable": publishId, children: "\u661F\u7A7A\u7801\u6682\u4E0D\u53EF\u7528" });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { className: "pp-hx-row", children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("code", { className: "pp-hx-code", "data-hx-entry-code": publishId, children: visitCode.code }),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      "button",
      {
        type: "button",
        className: "pp-hx-btn",
        "data-hx-copy-entry": publishId,
        disabled: !active,
        onClick: () => {
          void onCopy(visitCode.code ?? "").then((ok) => setFeedback(ok ? "ok" : "error"));
        },
        children: "\u590D\u5236\u661F\u7A7A\u7801"
      }
    ),
    feedback ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      "span",
      {
        className: feedback === "ok" ? "pp-hx-feedback" : "pp-hx-error",
        "data-hx-entry-copy-feedback": publishId,
        children: feedback === "ok" ? "\u590D\u5236\u6210\u529F" : "\u590D\u5236\u5931\u8D25"
      }
    ) : null
  ] });
}
function EntryCard({
  entry,
  state: state2,
  active,
  onCopy,
  onImageError
}) {
  const publisher = entry.publisher;
  const publisherKey = `publisher:${entry.publishId}`;
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("article", { className: "pp-hx-entry", "data-hx-entry": entry.publishId, children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
        Thumb,
        {
          url: publisher.avatar,
          alt: `${publisher.nickname}\u7684\u5934\u50CF`,
          fallback: state2.imageFallback[publisherKey] === true,
          onError: () => onImageError(publisherKey)
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { children: publisher.nickname }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { className: "pp-hx-muted", children: [
        "\u6279\u6B21 ",
        entry.batchId
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { className: "pp-hx-muted", children: [
        "\u5230\u671F ",
        formatBeijingTime(entry.stalePeriod.expireAt),
        "\uFF08\u5317\u4EAC\u65F6\u95F4\uFF09"
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { "data-hx-item-name": entry.publishId, children: entry.item.name }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "pp-hx-price", "data-hx-price": entry.publishId, children: entry.item.price === null ? "\u2014" : String(entry.item.price) }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(EntryCode, { visitCode: entry.visitCode, publishId: entry.publishId, active, onCopy })
    ] })
  ] });
}
function BoardPanel({
  segment,
  board,
  state: state2,
  active,
  handlers,
  onImageError
}) {
  const title = segmentTitle(segment);
  const list = board.list;
  const options = board.options;
  const entries = list ? pageEntries(list.entries, board.listPage) : [];
  const pages = list ? pageCount(list.entries.length) : 1;
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(
    "section",
    {
      className: "pp-hx-card pp-hx-col",
      "data-hx-board": segment,
      ...segment === "Goods" ? {} : {
        id: `pp-hx-board-${segment}`,
        role: "tabpanel",
        "aria-labelledby": `pp-hx-tab-${segment}`
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("h3", { children: [
            title,
            "\u770B\u677F"
          ] }),
          board.listStale || board.listStatus === "stale" ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "pp-hx-badge pp-hx-badge-warn", "data-hx-list-stale": segment, children: "\u53EF\u80FD\u5DF2\u8FC7\u671F" }) : null,
          board.optionsStale || board.optionsStatus === "stale" ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "pp-hx-badge pp-hx-badge-warn", "data-hx-options-stale": segment, children: "\u7B5B\u9009\u9009\u9879\u53EF\u80FD\u5DF2\u8FC7\u671F" }) : null
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-col", children: [
          /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(
            "form",
            {
              className: "pp-hx-row",
              "data-hx-options-form": segment,
              onSubmit: (event) => {
                event.preventDefault();
                handlers.onSubmitQuery(segment);
              },
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
                  "input",
                  {
                    className: "pp-hx-input",
                    "data-hx-options-input": segment,
                    value: board.optionsQueryDraft,
                    placeholder: "\u641C\u7D22\u7B5B\u9009\u7269\u54C1",
                    "aria-label": `\u641C\u7D22${title}\u7B5B\u9009\u7269\u54C1`,
                    readOnly: !active,
                    onChange: (event) => handlers.onDraft(segment, event.target.value)
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("button", { type: "submit", className: "pp-hx-btn", "data-hx-options-search": segment, disabled: !active, children: "\u641C\u7D22" }),
                /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "pp-hx-btn",
                    "data-hx-options-clear": segment,
                    disabled: !active || !board.optionsQueryDraft,
                    onClick: () => handlers.onClearQuery(segment),
                    children: "\u6E05\u9664"
                  }
                )
              ]
            }
          ),
          board.filterItemId !== null ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { children: [
              "\u5F53\u524D\u7B5B\u9009\uFF1A",
              board.filterName ?? `\u7269\u54C1 ${board.filterItemId}`
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
              "button",
              {
                type: "button",
                className: "pp-hx-btn",
                "data-hx-filter-clear": segment,
                disabled: !active,
                onClick: () => handlers.onClearFilter(segment),
                children: "\u53D6\u6D88\u7B5B\u9009"
              }
            )
          ] }) : null,
          board.optionsStatus === "loading" ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-empty", "data-hx-options-loading": segment, children: "\u6B63\u5728\u8BFB\u53D6\u7B5B\u9009\u9009\u9879\u2026" }) : null,
          board.optionsError ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-error", "data-hx-options-error": segment, children: [
            /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("p", { children: [
              "\u7B5B\u9009\u9009\u9879\u8BFB\u53D6\u5931\u8D25\uFF1A",
              board.optionsError.message
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
              "button",
              {
                type: "button",
                className: "pp-hx-btn",
                "data-hx-options-retry": segment,
                disabled: !active,
                onClick: () => handlers.onRetryOptions(segment),
                children: "\u91CD\u8BD5"
              }
            )
          ] }) : null,
          options && options.items.length === 0 && board.optionsStatus !== "loading" ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-empty", "data-hx-options-empty": segment, children: "\u6CA1\u6709\u53EF\u9009\u7B5B\u9009\u7269\u54C1" }) : null,
          options && options.items.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("div", { className: "pp-hx-row", children: options.items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
            "button",
            {
              type: "button",
              className: "pp-hx-chip",
              "data-hx-option": item.itemId,
              "aria-pressed": String(board.filterItemId) === String(item.itemId) ? "true" : "false",
              disabled: !active,
              onClick: () => handlers.onSelectOption(segment, item.itemId, item.name),
              children: item.name
            },
            item.itemId
          )) }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { className: "pp-hx-muted", children: [
              "\u7B5B\u9009\u9009\u9879\u7B2C ",
              board.optionsPage + 1,
              " \u9875"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
              "button",
              {
                type: "button",
                className: "pp-hx-btn",
                "data-hx-options-prev": segment,
                disabled: !active || board.optionsPage === 0 || board.optionsStatus === "loading",
                onClick: () => handlers.onOptionsPage(segment, "prev"),
                children: "\u4E0A\u4E00\u9875"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
              "button",
              {
                type: "button",
                className: "pp-hx-btn",
                "data-hx-options-next": segment,
                disabled: !active || board.optionsNextOffset == null || board.optionsStatus === "loading",
                onClick: () => handlers.onOptionsPage(segment, "next"),
                children: "\u4E0B\u4E00\u9875"
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-col", children: [
          board.listStatus === "loading" ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("p", { className: "pp-hx-empty", "data-hx-list-loading": segment, children: [
            "\u6B63\u5728\u8BFB\u53D6",
            title,
            "\u5E02\u96C6\u5217\u8868\u2026"
          ] }) : null,
          board.listError ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-error", "data-hx-list-error": segment, children: [
            /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("p", { children: [
              "\u5217\u8868\u8BFB\u53D6\u5931\u8D25\uFF1A",
              board.listError.message
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
              "button",
              {
                type: "button",
                className: "pp-hx-btn",
                "data-hx-list-retry": segment,
                disabled: !active,
                onClick: () => handlers.onRetryList(segment),
                children: "\u91CD\u8BD5"
              }
            )
          ] }) : null,
          list ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(import_jsx_runtime19.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { children: [
                "\u5171 ",
                list.entries.length,
                " \u4EF6"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { className: "pp-hx-muted", children: [
                "\u6279\u6B21 ",
                list.curBatchId || "\u2014"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { className: "pp-hx-muted", children: [
                "\u7B2C ",
                board.listPage + 1,
                " / ",
                pages,
                " \u9875"
              ] })
            ] }),
            list.entries.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-empty", "data-hx-list-empty": segment, children: "\u5F53\u524D\u6CA1\u6709\u53EF\u6D4F\u89C8\u7684\u5217\u8868" }) : /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("div", { className: "pp-hx-list", children: entries.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
              EntryCard,
              {
                entry,
                state: state2,
                active,
                onCopy: handlers.onCopy,
                onImageError
              },
              entry.publishId
            )) }),
            /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
                "button",
                {
                  type: "button",
                  className: "pp-hx-btn",
                  "data-hx-list-prev": segment,
                  disabled: !active || board.listPage === 0,
                  onClick: () => handlers.onListPage(segment, board.listPage - 1),
                  children: "\u4E0A\u4E00\u9875"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
                "button",
                {
                  type: "button",
                  className: "pp-hx-btn",
                  "data-hx-list-next": segment,
                  disabled: !active || board.listPage >= pages - 1,
                  onClick: () => handlers.onListPage(segment, board.listPage + 1),
                  children: "\u4E0B\u4E00\u9875"
                }
              )
            ] })
          ] }) : null
        ] })
      ]
    }
  );
}
function PublishTargetRow({
  target,
  selected,
  disabled,
  onToggle
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-target", "data-hx-target": target.id, children: [
    target.available ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("label", { className: "pp-hx-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
        "input",
        {
          type: "checkbox",
          "data-hx-target-checkbox": target.id,
          checked: selected,
          disabled,
          onChange: onToggle
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("strong", { children: target.label }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { className: "pp-hx-muted", children: [
        "\u5171 ",
        target.count,
        " \u4EF6"
      ] })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("strong", { children: target.label }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { className: "pp-hx-muted", children: [
        "\u5171 ",
        target.count,
        " \u4EF6"
      ] })
    ] }),
    target.counts ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("p", { className: "pp-hx-muted", "data-hx-target-counts": target.id, children: [
      "\u83DC\u4EF7 ",
      target.counts.prices,
      " \xB7 \u79CD\u5B50 ",
      target.counts.seeds,
      " \xB7 \u5546\u5E97 ",
      target.counts.shop
    ] }) : null,
    target.names.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-muted", "data-hx-target-names": target.id, children: target.names.join("\u3001") }) : null,
    !target.available ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("p", { className: "pp-hx-error", "data-hx-target-unavailable": target.id, children: [
      "\u4E0D\u53EF\u7528\uFF1A",
      target.reason ?? "\u5F53\u524D\u4E0D\u53EF\u7528"
    ] }) : null
  ] });
}
function PublishResultRow({ result }) {
  const statusText = result.status === "success" ? "\u6210\u529F" : result.status === "failed" ? "\u5931\u8D25" : "\u7ED3\u679C\u672A\u77E5";
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(
    "div",
    {
      className: `pp-hx-result pp-hx-result-${result.status}`,
      "data-hx-publish-result": result.id,
      "data-hx-result-status": result.status,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
            "span",
            {
              className: result.status === "success" ? "pp-hx-badge pp-hx-badge-ok" : result.status === "failed" ? "pp-hx-badge pp-hx-badge-warn" : "pp-hx-badge",
              children: statusText
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("strong", { children: result.label })
        ] }),
        result.message ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { children: result.message }) : null,
        result.counts ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("p", { className: "pp-hx-muted", children: [
          "\u83DC\u4EF7 ",
          result.counts.prices,
          " \xB7 \u79CD\u5B50 ",
          result.counts.seeds,
          " \xB7 \u5546\u5E97 ",
          result.counts.shop
        ] }) : null,
        result.skipped && result.skipped.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("ul", { className: "pp-hx-list", children: result.skipped.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("li", { children: [
          skippedTypeText(item.type),
          " ",
          item.name,
          "\uFF1A",
          item.reason
        ] }, `${item.type}-${item.name}-${index}`)) }) : null,
        result.remoteIds && result.remoteIds.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("p", { className: "pp-hx-muted", "data-hx-result-remote-ids": result.id, children: [
          "\u8FDC\u7AEF\u8BB0\u5F55\uFF1A",
          result.remoteIds.join("\u3001")
        ] }) : null
      ]
    }
  );
}
function PublishModal({
  publish,
  active,
  handlers
}) {
  if (!publish.open) return null;
  const preview = publish.preview;
  const selected = new Set(publish.selectedTargets);
  const retryTargets = publish.status === "results" ? retryableResultIds(publish.results) : [];
  const controlsDisabled = !active || publish.publishing;
  const confirmDisabled = controlsDisabled || publish.status !== "preview" || !preview || publish.selectedTargets.length === 0;
  const onBackdrop = (event) => {
    if (event.target === event.currentTarget) handlers.onClose();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("div", { className: "pp-hx-modal", "data-hx-publish-backdrop": "true", onClick: onBackdrop, children: /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(
    "div",
    {
      className: "pp-hx-dialog pp-hx-col",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": "\u53D1\u5E03\u9884\u89C8\u4E0E\u7ED3\u679C",
      "data-hx-publish-modal": "true",
      onClick: (event) => event.stopPropagation(),
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row pp-hx-between", children: [
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("strong", { children: "\u53D1\u5E03\u9884\u89C8" }),
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
            "button",
            {
              type: "button",
              className: "pp-hx-btn",
              "data-hx-publish-close": "true",
              disabled: publish.publishing,
              onClick: handlers.onClose,
              children: "\u5173\u95ED"
            }
          )
        ] }),
        publish.status === "loading" ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-empty", "data-hx-preview-loading": "true", children: "\u6B63\u5728\u751F\u6210\u53D1\u5E03\u9884\u89C8\u2026" }) : null,
        publish.previewError ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-error", "data-hx-preview-error": "true", role: "alert", children: [
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { children: publish.previewError.message }),
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
            "button",
            {
              type: "button",
              className: "pp-hx-btn",
              "data-hx-preview-retry": "true",
              disabled: controlsDisabled,
              onClick: handlers.onPreview,
              children: "\u91CD\u8BD5\u9884\u89C8"
            }
          )
        ] }) : null,
        publish.publishing ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-muted", "data-hx-publishing": "true", role: "status", children: "\u6B63\u5728\u53D1\u5E03\u2026" }) : null,
        preview ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(import_jsx_runtime19.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("p", { className: "pp-hx-muted", "data-hx-plan-expiry": "true", children: [
            "\u65B9\u6848\u6709\u6548\u671F\u81F3 ",
            formatBeijingTime(preview.expiresAt),
            "\uFF08\u5317\u4EAC\u65F6\u95F4\uFF09"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-muted", "data-hx-with-visit-code": preview.withVisitCode ? "true" : "false", children: preview.withVisitCode ? "\u5305\u542B\u661F\u7A7A\u7801" : "\u4E0D\u5305\u542B\u661F\u7A7A\u7801" }),
          preview.withVisitCode && preview.code ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("p", { className: "pp-hx-muted", children: [
            "\u661F\u7A7A\u7801\uFF1A",
            /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("code", { className: "pp-hx-code", children: preview.code })
          ] }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-warn", "data-hx-share-sanha": "true", children: preview.shareSanha ? "\u53D1\u5E03\u5230\u661F\u5E03\u7EC8\u7AEF\u53EF\u80FD\u540C\u6B65\u5230\u661F\u5149\u5C0F\u7AD9\uFF08shareSanha \u9ED8\u8BA4\u5F00\u542F\uFF09\u3002" : "\u4E0D\u4F1A\u540C\u6B65\u5230\u661F\u5149\u5C0F\u7AD9\u3002" }),
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("div", { className: "pp-hx-list", "data-hx-preview-targets": "true", children: preview.targets.map((target) => /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
            PublishTargetRow,
            {
              target,
              selected: selected.has(target.id),
              disabled: controlsDisabled || publish.status !== "preview",
              onToggle: () => handlers.onToggleTarget(target.id)
            },
            target.id
          )) }),
          preview.skipped.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { "data-hx-preview-skipped": "true", children: [
            /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("p", { className: "pp-hx-muted", children: [
              "\u5DF2\u8DF3\u8FC7 ",
              preview.skipped.length,
              " \u9879"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("ul", { className: "pp-hx-list", children: preview.skipped.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("li", { children: [
              skippedTypeText(item.type),
              " ",
              item.name,
              "\uFF1A",
              item.reason
            ] }, `${item.type}-${item.name}-${index}`)) })
          ] }) : null,
          preview.warnings.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("div", { "data-hx-preview-warnings": "true", children: /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("ul", { className: "pp-hx-list", children: preview.warnings.map((warning, index) => /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("li", { children: warning }, index)) }) }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-muted", "data-hx-visibility-reminder": "true", children: "\u53D1\u5E03\u540E\u5185\u5BB9\u5C06\u5728\u5E02\u96C6\u4E2D\u516C\u5F00\u53EF\u89C1" })
        ] }) : null,
        publish.publishError ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-error", "data-hx-publish-error": publish.publishError.kind, role: "alert", children: [
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { children: publish.publishError.message }),
          publish.publishError.kind === "conflict" ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { children: "\u5E02\u96C6\u6570\u636E\u5DF2\u53D8\u5316\u6216\u65B9\u6848\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u9884\u89C8\u3002" }) : null,
          publish.publishError.kind === "conflict" ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
            "button",
            {
              type: "button",
              className: "pp-hx-btn pp-hx-btn-primary",
              "data-hx-repreview": "true",
              disabled: controlsDisabled,
              onClick: handlers.onPreview,
              children: "\u91CD\u65B0\u9884\u89C8"
            }
          ) : null
        ] }) : null,
        preview ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { className: "pp-hx-muted", children: [
            "\u5DF2\u9009 ",
            publish.selectedTargets.length,
            " \u9879"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
            "button",
            {
              type: "button",
              className: "pp-hx-btn pp-hx-btn-primary",
              "data-hx-publish-confirm": "true",
              disabled: confirmDisabled,
              onClick: handlers.onConfirm,
              children: publish.publishing ? "\u6B63\u5728\u53D1\u5E03\u2026" : "\u786E\u8BA4\u53D1\u5E03"
            }
          )
        ] }) : null,
        publish.results.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("div", { className: "pp-hx-results", "data-hx-publish-results": "true", children: publish.results.map((result) => /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(PublishResultRow, { result }, result.id)) }) : null,
        retryTargets.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-col", "data-hx-retry-box": "true", children: [
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-warn", children: "\u91CD\u8BD5\u53EF\u80FD\u91CD\u590D\u516C\u5F00" }),
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
            "button",
            {
              type: "button",
              className: "pp-hx-btn",
              "data-hx-publish-retry": "true",
              disabled: controlsDisabled,
              onClick: handlers.onRetry,
              children: "\u91CD\u8BD5\u5931\u8D25/\u672A\u77E5\u9879"
            }
          )
        ] }) : null
      ]
    }
  ) });
}
function HaoxingyouMarketView(props) {
  const { active = true, api: injectedApi, now, onOpenProfile } = props;
  const [state2, dispatch] = (0, import_react11.useReducer)(
    reduceHaoxingyou,
    props.initialState,
    (seed) => initialHaoxingyouState(seed)
  );
  const [, setTick] = (0, import_react11.useState)(0);
  const stateRef = (0, import_react11.useRef)(state2);
  stateRef.current = state2;
  const activeRef = (0, import_react11.useRef)(active);
  activeRef.current = active;
  const nowRef = (0, import_react11.useRef)(now);
  nowRef.current = now;
  const apiRef = (0, import_react11.useRef)(injectedApi ?? null);
  if (injectedApi) apiRef.current = injectedApi;
  const pendingRef = (0, import_react11.useRef)(/* @__PURE__ */ new Map());
  const publishPendingRef = (0, import_react11.useRef)(false);
  const reqRef = (0, import_react11.useRef)(0);
  const aliveRef = (0, import_react11.useRef)(true);
  const currentNow = () => (nowRef.current ?? Date.now)();
  (0, import_react11.useEffect)(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  (0, import_react11.useEffect)(() => {
    writeClientLog("info", "market.view.mount", {
      active,
      hasInjectedApi: injectedApi !== void 0
    });
  }, []);
  const lastActiveLogRef = (0, import_react11.useRef)(null);
  (0, import_react11.useEffect)(() => {
    if (lastActiveLogRef.current === active) return;
    lastActiveLogRef.current = active;
    writeClientLog("info", "market.view.activate", {
      active,
      hasState: hasAnyData(stateRef.current)
    });
  }, [active]);
  (0, import_react11.useEffect)(() => {
    if (!active) return;
    const id = setInterval(() => {
      setTick((value) => (value + 1) % 1e6);
    }, 1e3);
    return () => clearInterval(id);
  }, [active]);
  (0, import_react11.useEffect)(() => {
    if (!state2.publish.open || state2.publish.publishing) return;
    if (typeof window === "undefined") return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        pendingRef.current.delete("preview");
        dispatch({ type: "publish/close" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state2.publish.open, state2.publish.publishing]);
  async function fetchHome(refresh) {
    const api2 = apiRef.current;
    if (!api2) return;
    const key = "home";
    const reqId = ++reqRef.current;
    pendingRef.current.set(key, reqId);
    dispatch({ type: "load/start", target: "home", reqId, at: currentNow(), refresh });
    if (refresh) logRefresh("home", "start");
    let result;
    try {
      result = refresh ? await api2.home({ refresh: true }) : await api2.home();
    } catch (error) {
      result = failureResult(error);
    }
    if (!aliveRef.current) return;
    if (pendingRef.current.get(key) !== reqId) return;
    pendingRef.current.delete(key);
    dispatch({ type: "load/result", target: "home", reqId, at: currentNow(), result });
    logLoadResult("home", result);
    if (refresh) logRefresh("home", result.ok ? "ok" : "error");
  }
  async function fetchList(segment, options = {}) {
    const api2 = apiRef.current;
    if (!api2) return;
    const key = `list:${segment}`;
    const reqId = ++reqRef.current;
    pendingRef.current.set(key, reqId);
    const refresh = options.refresh === true;
    dispatch({ type: "load/start", target: key, reqId, at: currentNow(), refresh });
    const section = segment === "Goods" ? "shop" : "board";
    if (refresh) logRefresh(section, "start");
    const request = { type: segment };
    const filterItemId = options.filterItemId === void 0 ? boardOf(stateRef.current, segment).filterItemId : options.filterItemId;
    if (filterItemId != null) request.filterItemId = filterItemId;
    if (refresh) request.refresh = true;
    let result;
    try {
      result = await api2.list(request);
    } catch (error) {
      result = failureResult(error);
    }
    if (!aliveRef.current) return;
    if (pendingRef.current.get(key) !== reqId) return;
    pendingRef.current.delete(key);
    dispatch({ type: "load/result", target: key, reqId, at: currentNow(), result });
    logLoadResult(section, result);
    if (refresh) logRefresh(section, result.ok ? "ok" : "error");
  }
  async function fetchOptions(segment, options = {}) {
    const api2 = apiRef.current;
    if (!api2) return;
    const key = `options:${segment}`;
    const reqId = ++reqRef.current;
    pendingRef.current.set(key, reqId);
    const refresh = options.refresh === true;
    dispatch({ type: "load/start", target: key, reqId, at: currentNow(), refresh });
    if (refresh) logRefresh("options", "start");
    const board = boardOf(stateRef.current, segment);
    const query = options.query === void 0 ? board.optionsQuery : options.query;
    const offset = options.offset === void 0 ? board.optionsOffset : options.offset;
    const request = { type: segment };
    if (query.length > 0) request.query = query;
    if (offset > 0) request.offset = offset;
    if (refresh) request.refresh = true;
    let result;
    try {
      result = await api2.options(request);
    } catch (error) {
      result = failureResult(error);
    }
    if (!aliveRef.current) return;
    if (pendingRef.current.get(key) !== reqId) return;
    pendingRef.current.delete(key);
    dispatch({ type: "load/result", target: key, reqId, at: currentNow(), result });
    logLoadResult("options", result);
    if (refresh) logRefresh("options", result.ok ? "ok" : "error");
  }
  (0, import_react11.useEffect)(() => {
    if (!active) return;
    if (!apiRef.current) return;
    const current = state2;
    if (current.home.status === "idle") void fetchHome(false);
    const board = boardOf(current, current.marketSegment);
    if (board.listStatus === "idle") void fetchList(current.marketSegment, {});
    if (board.optionsStatus === "idle") void fetchOptions(current.marketSegment, {});
    if (current.shop.listStatus === "idle") void fetchList("Goods", {});
    if (current.shop.optionsStatus === "idle") void fetchOptions("Goods", {});
  }, [active, state2]);
  const authWarning = state2.auth.shown ? null : findAuthWarning(state2.home.data?.meta);
  const authShown = state2.auth.shown || Boolean(authWarning);
  const authReason = state2.auth.shown ? state2.auth.reason : authWarning ? authWarning.reason ?? "unbound" : null;
  const authHasStale = authShown ? state2.auth.hasStale || hasAnyData(state2) : false;
  const lastAuthLogRef = (0, import_react11.useRef)(null);
  (0, import_react11.useEffect)(() => {
    if (!authShown || !authReason) {
      lastAuthLogRef.current = null;
      return;
    }
    const key = `${authReason}:${authHasStale}`;
    if (lastAuthLogRef.current === key) return;
    lastAuthLogRef.current = key;
    writeClientLog("info", "market.view.auth_card", { reason: authReason, hasStale: authHasStale });
  }, [authShown, authReason, authHasStale]);
  const home = state2.home;
  const homeData = home.data;
  const homeStale = home.stale || home.status === "stale" || homeData?.meta.stale === true;
  const anyBoardStale = state2.boards.Crop.listStale || state2.boards.Seed.listStale || state2.shop.listStale || state2.boards.Crop.optionsStale || state2.boards.Seed.optionsStale || state2.shop.optionsStale;
  const staleAny = authHasStale || homeStale || anyBoardStale;
  function handleRefresh() {
    if (!activeRef.current) return;
    const current = stateRef.current;
    const segment = current.marketSegment;
    void fetchHome(true);
    void fetchList(segment, { refresh: true });
    void fetchOptions(segment, { refresh: true });
    void fetchList("Goods", { refresh: true });
    void fetchOptions("Goods", { refresh: true });
  }
  async function handleCopy(text) {
    if (!activeRef.current) return false;
    const ok = await copyTextToClipboard(text);
    if (!aliveRef.current) return false;
    const outcome = ok ? "ok" : "error";
    dispatch({ type: "copy/result", outcome });
    writeClientLog(ok ? "info" : "warn", "market.view.copy_code", { outcome });
    return ok;
  }
  function handleOpenProfile() {
    if (!onOpenProfile) return;
    writeClientLog("info", "market.panel.open_profile", { from: "haoxingyou" });
    onOpenProfile();
  }
  function handleSegment(segment) {
    if (!activeRef.current) return;
    if (stateRef.current.marketSegment === segment) return;
    dispatch({ type: "segment/select", segment });
    logFilter(segment, "tab", true);
  }
  const boardHandlers = {
    onDraft(segment, draft) {
      if (!activeRef.current) return;
      dispatch({ type: "filter/query-draft", segment, draft });
    },
    onSubmitQuery(segment) {
      if (!activeRef.current) return;
      const board = boardOf(stateRef.current, segment);
      const query = board.optionsQueryDraft.trim();
      dispatch({ type: "filter/query-submit", segment, query });
      logFilter(segment, "query", query.length > 0);
      void fetchOptions(segment, { query, offset: 0 });
    },
    onClearQuery(segment) {
      if (!activeRef.current) return;
      dispatch({ type: "filter/query-clear", segment });
      logFilter(segment, "query", false);
      void fetchOptions(segment, { query: "", offset: 0 });
    },
    onSelectOption(segment, itemId, name2) {
      if (!activeRef.current) return;
      const numeric = Number(itemId);
      if (!Number.isFinite(numeric)) return;
      dispatch({ type: "filter/item", segment, itemId: numeric, name: name2 });
      logFilter(segment, "item", true);
      void fetchList(segment, { filterItemId: numeric });
    },
    onClearFilter(segment) {
      if (!activeRef.current) return;
      dispatch({ type: "filter/item-clear", segment });
      logFilter(segment, "item", false);
      void fetchList(segment, { filterItemId: null });
    },
    onRetryOptions(segment) {
      if (!activeRef.current) return;
      const board = boardOf(stateRef.current, segment);
      void fetchOptions(segment, { query: board.optionsQuery, offset: board.optionsOffset });
    },
    onOptionsPage(segment, direction) {
      if (!activeRef.current) return;
      const board = boardOf(stateRef.current, segment);
      const plan = resolveOptionsPage(board, direction);
      if (!plan) return;
      dispatch({ type: "options/page", segment, direction });
      logFilter(segment, "page", true);
      void fetchOptions(segment, { query: board.optionsQuery, offset: plan.offset });
    },
    onRetryList(segment) {
      if (!activeRef.current) return;
      const board = boardOf(stateRef.current, segment);
      void fetchList(segment, { filterItemId: board.filterItemId });
    },
    onListPage(segment, page) {
      if (!activeRef.current) return;
      dispatch({ type: "board/list-page", segment, page });
      logFilter(segment, "page", page > 0);
    },
    onCopy(text) {
      return handleCopy(text);
    }
  };
  async function runPreview() {
    const api2 = apiRef.current;
    if (!api2 || !activeRef.current) return;
    const key = "preview";
    const reqId = ++reqRef.current;
    pendingRef.current.set(key, reqId);
    dispatch({ type: "preview/start", reqId, reset: true });
    let result;
    try {
      result = await api2.previewPublish();
    } catch (error) {
      result = failureResult(error);
    }
    if (!aliveRef.current) return;
    if (pendingRef.current.get(key) !== reqId) return;
    pendingRef.current.delete(key);
    dispatch({ type: "preview/result", reqId, at: currentNow(), result });
    if (result.ok) {
      writeClientLog("info", "market.view.preview", {
        outcome: "ok",
        availableTargets: availableTargetIds(result.data).length,
        skipped: result.data.skipped.length
      });
    } else {
      writeClientLog("warn", "market.view.preview", {
        outcome: "error",
        availableTargets: 0,
        skipped: 0
      });
    }
  }
  async function runPublish(targets, phase) {
    const api2 = apiRef.current;
    if (!api2 || !activeRef.current) return;
    const publish = stateRef.current.publish;
    if (!publish.preview || publish.publishing) return;
    if (publishPendingRef.current) return;
    const available = new Set(availableTargetIds(publish.preview));
    const valid = [];
    for (const id of targets) {
      if (available.has(id) && !valid.includes(id)) valid.push(id);
    }
    if (valid.length === 0) return;
    publishPendingRef.current = true;
    const reqId = ++reqRef.current;
    const planId = publish.preview.planId;
    const targetText = valid.join(",");
    writeClientLog("info", "market.view.publish", { targets: targetText, phase, outcome: "start" });
    dispatch({
      type: "publish/start",
      reqId,
      targets: valid,
      ...phase === "retry" ? { retry: true } : {}
    });
    let result;
    try {
      result = await api2.publish({ planId, targets: valid });
    } catch (error) {
      result = failureResult(error);
    }
    publishPendingRef.current = false;
    if (!aliveRef.current) return;
    dispatch({ type: "publish/result", reqId, at: currentNow(), result });
    if (result.ok) {
      const results = result.data.results;
      writeClientLog("info", "market.view.publish", {
        targets: targetText,
        phase: "result",
        outcome: publishResultOutcome(results),
        results: results.map((item) => `${item.id}:${item.status}`).join(","),
        statuses: resultsStatusSummary(results)
      });
    } else {
      writeClientLog("warn", "market.view.publish", {
        targets: targetText,
        phase: "result",
        outcome: result.error.kind
      });
    }
  }
  function handlePublishOpen() {
    if (!activeRef.current) return;
    void runPreview();
  }
  function handleToggleTarget(target) {
    if (!activeRef.current) return;
    dispatch({ type: "publish/toggle-target", target });
  }
  function handleConfirmPublish() {
    if (!activeRef.current) return;
    const publish = stateRef.current.publish;
    if (publish.publishing || publish.status !== "preview") return;
    void runPublish(publish.selectedTargets, "confirm");
  }
  function handleRetryPublish() {
    if (!activeRef.current) return;
    const publish = stateRef.current.publish;
    if (publish.publishing || publish.status !== "results") return;
    const targets = retryableResultIds(publish.results);
    if (targets.length === 0) return;
    const targetText = targets.join(",");
    if (publish.results.some((item) => item.status === "failed")) {
      writeClientLog("info", "market.view.retry", { targets: targetText, reason: "failed" });
    }
    const unknownTargets = publish.results.filter((item) => item.status === "unknown").map((item) => item.id);
    if (unknownTargets.length > 0) {
      writeClientLog("info", "market.view.retry", { targets: unknownTargets.join(","), reason: "unknown" });
    }
    void runPublish(targets, "retry");
  }
  function handleClosePublish() {
    if (stateRef.current.publish.publishing) return;
    pendingRef.current.delete("preview");
    dispatch({ type: "publish/close" });
  }
  const publishHandlers = {
    onClose: handleClosePublish,
    onPreview: () => {
      if (!activeRef.current) return;
      void runPreview();
    },
    onToggleTarget: handleToggleTarget,
    onConfirm: handleConfirmPublish,
    onRetry: handleRetryPublish
  };
  const headerHint = "\u597D\u661F\u53CB\u5E02\u96C6\u6570\u636E\u6765\u81EA\u7C73\u6E38\u793E\u6D3B\u52A8\u9875\uFF08\u975E\u516C\u5F00\u6D3B\u52A8\u63A5\u53E3\uFF0C\u5185\u5BB9\u53EF\u80FD\u968F\u65F6\u53D8\u5316\uFF09\u3002";
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-root", "data-haoxingyou-root": "true", "data-hx-active": active ? "true" : "false", children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(HaoxingyouStyles, {}),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("header", { className: "pp-hx-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-col", children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("h2", { children: "\u597D\u661F\u53CB\u5E02\u96C6" }),
        /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-muted", "data-hx-source-note": "mixed", children: headerHint }),
        /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-muted", "data-hx-source": "xbgdtool", children: "\u661F\u5E03\u7EC8\u7AEF\u6570\u636E\u7531\u73A9\u5BB6\u793E\u533A\u6574\u7406\uFF0C\u4E3A\u975E\u5B98\u65B9\u6765\u6E90\uFF0C\u661F\u7A7A\u7801\u53EF\u80FD\u5DF2\u88AB\u4E3B\u4EBA\u5173\u95ED\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("div", { className: "pp-hx-tabs", role: "tablist", "aria-label": "\u597D\u661F\u53CB\u770B\u677F\u677F\u5757", children: SEGMENTS.map((segment) => /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
        "button",
        {
          type: "button",
          role: "tab",
          id: `pp-hx-tab-${segment.key}`,
          "data-hx-segment": segment.key,
          "aria-selected": state2.marketSegment === segment.key ? "true" : "false",
          "aria-controls": `pp-hx-board-${segment.key}`,
          disabled: !active,
          onClick: () => handleSegment(segment.key),
          children: segment.label
        },
        segment.key
      )) })
    ] }),
    authShown ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("section", { className: "pp-hx-auth", "data-hx-auth-card": authReason ?? "unbound", role: "alert", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("p", { className: "pp-hx-auth-text", "data-hx-auth-text": "true", children: authReasonText(authReason) }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
          "button",
          {
            type: "button",
            className: "pp-hx-btn",
            "data-hx-open-profile": "true",
            disabled: !onOpenProfile,
            "aria-disabled": onOpenProfile ? void 0 : "true",
            onClick: handleOpenProfile,
            children: "\u53BB\u7ED1\u5B9A"
          }
        ),
        !onOpenProfile ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { "data-hx-open-profile-disabled": "true", children: "\u8BF7\u5728\u300C\u6863\u6848\u300D\u4E2D\u7ED1\u5B9A\u7C73\u6E38\u793E\u8D26\u53F7" }) : null
      ] })
    ] }) : null,
    staleAny ? /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "pp-hx-stale", "data-hx-stale-banner": "true", role: "status", children: [
      "\u5F53\u524D\u663E\u793A\u7684\u53EF\u80FD\u5DF2\u8FC7\u671F\u7684\u6570\u636E \xB7 \u4E0A\u6B21\u6210\u529F",
      " ",
      formatBeijingTime(state2.lastSuccessAt ?? homeData?.meta.fetchedAt ?? null),
      "\uFF08\u5317\u4EAC\u65F6\u95F4\uFF09"
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      MineSection,
      {
        home,
        state: state2,
        nowMs: currentNow(),
        active,
        onRefresh: handleRefresh,
        onPublishOpen: handlePublishOpen,
        onOpenProfile,
        onCopy: (code) => void handleCopy(code),
        onImageError: (key) => dispatch({ type: "image/error", key })
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      BoardPanel,
      {
        segment: state2.marketSegment,
        board: state2.boards[state2.marketSegment],
        state: state2,
        active,
        handlers: boardHandlers,
        onImageError: (key) => dispatch({ type: "image/error", key })
      }
    ),
    ["Crop", "Seed"].filter((segment) => segment !== state2.marketSegment).map((segment) => /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      "section",
      {
        id: `pp-hx-board-${segment}`,
        role: "tabpanel",
        "aria-labelledby": `pp-hx-tab-${segment}`,
        hidden: true
      },
      segment
    )),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      BoardPanel,
      {
        segment: "Goods",
        board: state2.shop,
        state: state2,
        active,
        handlers: boardHandlers,
        onImageError: (key) => dispatch({ type: "image/error", key })
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(PublishModal, { publish: state2.publish, active, handlers: publishHandlers })
  ] });
}

// src/client/views/OnlineView.tsx
var import_react12 = require("react");

// src/client/online-api.ts
var DEFAULT_BASE = "/petit-planet/api";
var DEFAULT_TTL_MS = 45e3;
var ERROR_KINDS = /* @__PURE__ */ new Set([
  "invalid",
  "not-mapped",
  "not-found",
  "unavailable",
  "server",
  "network"
]);
function isRecord4(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function withoutOk(body) {
  const snapshot = {};
  for (const [key, value] of Object.entries(body)) {
    if (key !== "ok") snapshot[key] = value;
  }
  return snapshot;
}
function parseError(raw, status, attachStatus) {
  const kind = isRecord4(raw) && typeof raw.kind === "string" && ERROR_KINDS.has(raw.kind) ? raw.kind : "server";
  const message = isRecord4(raw) && typeof raw.message === "string" && raw.message.trim() ? raw.message : `\u8BF7\u6C42\u5931\u8D25\uFF08${status}\uFF09`;
  return attachStatus ? { kind, message, status } : { kind, message };
}
function serverError(status) {
  return { kind: "server", message: `\u8BF7\u6C42\u5931\u8D25\uFF08${status}\uFF09`, status };
}
function networkError2() {
  return { kind: "network", message: "\u65E0\u6CD5\u8FDE\u63A5\u5230\u63D2\u4EF6\u670D\u52A1" };
}
function buildUrl2(base, path, params, withRefresh) {
  const query = [];
  for (const [key, value] of params) {
    if (value === void 0) continue;
    query.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  if (withRefresh) query.push("refresh=1");
  const suffix = query.length > 0 ? `?${query.join("&")}` : "";
  return `${base}/online/${path}${suffix}`;
}
async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return void 0;
  }
}
async function fetchEnvelope(fetchImpl, url, parseSuccess) {
  let response;
  try {
    response = await fetchImpl(url, { credentials: "same-origin" });
  } catch {
    return { ok: false, error: networkError2() };
  }
  const status = response.status;
  const httpOk = typeof response.ok === "boolean" ? response.ok : status >= 200 && status < 300;
  const body = await readJson(response);
  if (isRecord4(body) && body.ok === true && httpOk) {
    const parsed = parseSuccess(body);
    if (parsed.ok) return { ok: true, snapshot: parsed.snapshot };
    return { ok: false, error: serverError(status) };
  }
  if (isRecord4(body) && body.ok === false && isRecord4(body.error)) {
    return { ok: false, error: parseError(body.error, status, !httpOk) };
  }
  if (!httpOk) return { ok: false, error: serverError(status) };
  return { ok: false, error: serverError(status) };
}
function createOnlineApiClient(options = {}) {
  const fetchImpl = options.fetchImpl ?? (typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : void 0);
  const now = options.now ?? (() => Date.now());
  const base = (options.base ?? DEFAULT_BASE).replace(/\/+$/, "");
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const cache = /* @__PURE__ */ new Map();
  const inFlight = /* @__PURE__ */ new Map();
  async function runCached(section, cacheKey, url, refresh, parseSuccess) {
    if (!refresh) {
      const entry = cache.get(cacheKey);
      if (entry !== void 0) {
        const ageMs = now() - entry.at;
        if (ageMs < ttlMs) {
          writeClientLog("info", "online.client.cache.hit", { section, ageMs });
          return { ok: true, ...entry.snapshot };
        }
      }
    }
    const pending = inFlight.get(cacheKey);
    if (pending !== void 0) return await pending;
    writeClientLog("info", "online.client.request", {
      section,
      refresh,
      fromCache: false
    });
    const promise = (async () => {
      if (fetchImpl === void 0) {
        const cached2 = cache.get(cacheKey);
        writeClientLog("warn", "online.client.fetch.fail", {
          section,
          kind: "network",
          hasCached: cached2 !== void 0
        });
        return cached2 !== void 0 ? { ok: false, error: networkError2(), cached: cached2.snapshot } : { ok: false, error: networkError2() };
      }
      const outcome = await fetchEnvelope(fetchImpl, url, parseSuccess);
      if (outcome.ok) {
        cache.set(cacheKey, { at: now(), snapshot: outcome.snapshot });
        return { ok: true, ...outcome.snapshot };
      }
      const cached = cache.get(cacheKey);
      writeClientLog("warn", "online.client.fetch.fail", {
        section,
        kind: outcome.error.kind,
        hasCached: cached !== void 0
      });
      return cached !== void 0 ? { ok: false, error: outcome.error, cached: cached.snapshot } : { ok: false, error: outcome.error };
    })();
    inFlight.set(cacheKey, promise);
    try {
      return await promise;
    } finally {
      if (inFlight.get(cacheKey) === promise) inFlight.delete(cacheKey);
    }
  }
  const parseOverview = (body) => isRecord4(body.overview) && isRecord4(body.meta) ? { ok: true, snapshot: withoutOk(body) } : { ok: false };
  const parseMarket = (body) => typeof body.crop === "string" && Array.isArray(body.quotes) && isRecord4(body.meta) ? { ok: true, snapshot: withoutOk(body) } : { ok: false };
  const parseShops = (body) => (body.item === null || body.item === void 0 || isRecord4(body.item)) && Array.isArray(body.stores) && isRecord4(body.meta) ? { ok: true, snapshot: withoutOk(body) } : { ok: false };
  const parseConsign = (body) => isRecord4(body.item) && Array.isArray(body.listings) && isRecord4(body.meta) ? { ok: true, snapshot: withoutOk(body) } : { ok: false };
  const parseBlueprints = (body) => Array.isArray(body.items) && typeof body.page === "number" && typeof body.totalPages === "number" && typeof body.total === "number" && isRecord4(body.meta) ? { ok: true, snapshot: withoutOk(body) } : { ok: false };
  const parseBlueprint = (body) => isRecord4(body.blueprint) && isRecord4(body.meta) ? { ok: true, snapshot: withoutOk(body) } : { ok: false };
  const parsePlanet = (body) => isRecord4(body.planet) && isRecord4(body.meta) ? { ok: true, snapshot: withoutOk(body) } : { ok: false };
  const parseItems = (body) => typeof body.total === "number" && Array.isArray(body.items) && isRecord4(body.mapping) ? { ok: true, snapshot: withoutOk(body) } : { ok: false };
  return {
    overview(opts = {}) {
      const refresh = opts.refresh === true;
      const url = buildUrl2(base, "overview", [], refresh);
      return runCached("overview", "overview", url, refresh, parseOverview);
    },
    market(crop, opts = {}) {
      const refresh = opts.refresh === true;
      const value = String(crop ?? "");
      const url = buildUrl2(base, "market", [["crop", value]], refresh);
      return runCached("market", `market:${value}`, url, refresh, parseMarket);
    },
    shops(catalogId, opts = {}) {
      const refresh = opts.refresh === true;
      const value = catalogId === void 0 || catalogId === null ? "" : String(catalogId).trim();
      const page = opts.page ?? 1;
      const params = value ? [["item", value]] : [["page", page]];
      const url = buildUrl2(base, "shops", params, refresh);
      const cacheKey = value ? `shops:${value}` : `shops:list:${page}`;
      return runCached("shops", cacheKey, url, refresh, parseShops);
    },
    consign(catalogId, opts = {}) {
      const refresh = opts.refresh === true;
      const value = String(catalogId ?? "");
      const url = buildUrl2(
        base,
        "consign",
        [
          ["item", value],
          ["sort", "new"]
        ],
        refresh
      );
      return runCached("consign", `consign:${value}`, url, refresh, parseConsign);
    },
    blueprints(opts = {}) {
      const refresh = opts.refresh === true;
      const query = opts.query ?? "";
      const page = opts.page ?? 1;
      const url = buildUrl2(
        base,
        "blueprints",
        [
          ["q", query],
          ["page", page]
        ],
        refresh
      );
      return runCached(
        "blueprints",
        `blueprints:${JSON.stringify([query, page])}`,
        url,
        refresh,
        parseBlueprints
      );
    },
    blueprint(id, opts = {}) {
      const refresh = opts.refresh === true;
      const value = String(id ?? "");
      const url = buildUrl2(base, "blueprint", [["id", value]], refresh);
      return runCached("blueprint", `blueprint:${value}`, url, refresh, parseBlueprint);
    },
    planet(code, opts = {}) {
      const refresh = opts.refresh === true;
      const normalized = String(code ?? "").trim().toUpperCase();
      const url = buildUrl2(base, "planet", [["code", normalized]], refresh);
      return runCached("planet", `planet:${normalized}`, url, refresh, parsePlanet);
    },
    async items(opts = {}) {
      const query = opts.query ?? "";
      const params = [["q", query]];
      if (opts.category !== void 0 && opts.category !== "") {
        params.push(["category", opts.category]);
      }
      if (opts.limit !== void 0 && opts.limit !== null) {
        params.push(["limit", opts.limit]);
      }
      const url = buildUrl2(base, "items", params, false);
      writeClientLog("info", "online.client.request", {
        section: "items",
        refresh: false,
        fromCache: false
      });
      if (fetchImpl === void 0) {
        const error = networkError2();
        writeClientLog("warn", "online.client.fetch.fail", {
          section: "items",
          kind: error.kind,
          hasCached: false
        });
        return { ok: false, error };
      }
      const outcome = await fetchEnvelope(fetchImpl, url, parseItems);
      if (outcome.ok) {
        return { ok: true, ...outcome.snapshot };
      }
      writeClientLog("warn", "online.client.fetch.fail", {
        section: "items",
        kind: outcome.error.kind,
        hasCached: false
      });
      return { ok: false, error: outcome.error };
    }
  };
}

// src/client/online-wishlist.ts
var ONLINE_WISHLIST_KEY = "petit-planet:online-wishlist:v1";
function isRecord5(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function normalizeText(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}
function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return void 0;
  }
}
function asStorage(value) {
  if (!isRecord5(value)) return null;
  if (typeof value.getItem !== "function" || typeof value.setItem !== "function") return null;
  return value;
}
function parseStored(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord5(data) || data.version !== 1 || !Array.isArray(data.items)) return null;
  const seen = /* @__PURE__ */ new Set();
  const items = [];
  for (const entry of data.items) {
    if (!isRecord5(entry)) return null;
    const catalogId = normalizeText(entry.catalogId);
    const title = normalizeText(entry.title);
    if (catalogId === null || title === null) return null;
    if (typeof entry.addedAt !== "string" || Number.isNaN(Date.parse(entry.addedAt))) return null;
    if (seen.has(catalogId)) continue;
    seen.add(catalogId);
    items.push({ catalogId, title, addedAt: entry.addedAt });
  }
  return items;
}
function createOnlineWishlist(options = {}) {
  const now = options.now ?? (() => /* @__PURE__ */ new Date());
  const candidate = options.storage === void 0 ? defaultStorage() : options.storage;
  const storage = asStorage(candidate);
  let canPersist = storage !== null;
  let items = [];
  const logLoad = (reset) => {
    writeClientLog("info", "online.wishlist.load", { count: items.length, reset });
  };
  const degrade = (op) => {
    canPersist = false;
    writeClientLog("warn", "online.wishlist.persist.fail", { op });
  };
  if (storage === null) {
    logLoad(false);
    degrade("read");
  } else {
    let raw = null;
    let readOk = true;
    try {
      raw = storage.getItem(ONLINE_WISHLIST_KEY);
    } catch {
      readOk = false;
    }
    if (!readOk) {
      logLoad(false);
      degrade("read");
    } else if (raw === null) {
      logLoad(false);
    } else {
      const parsed = parseStored(raw);
      if (parsed === null) {
        items = [];
        logLoad(true);
        writeClientLog("warn", "online.wishlist.persist.fail", { op: "reset" });
        try {
          if (typeof storage.removeItem === "function") storage.removeItem(ONLINE_WISHLIST_KEY);
          else storage.setItem(ONLINE_WISHLIST_KEY, JSON.stringify({ version: 1, items: [] }));
        } catch {
          degrade("write");
        }
      } else {
        items = parsed;
        logLoad(false);
      }
    }
  }
  const persist = () => {
    if (!canPersist || storage === null) return;
    const stored = {
      version: 1,
      items: items.map(({ catalogId, title, addedAt }) => ({ catalogId, title, addedAt }))
    };
    try {
      storage.setItem(ONLINE_WISHLIST_KEY, JSON.stringify(stored));
    } catch {
      degrade("write");
    }
  };
  return {
    list() {
      return items.map((item) => ({ ...item }));
    },
    add(input) {
      if (!isRecord5(input)) return null;
      const catalogId = normalizeText(input.catalogId);
      const title = normalizeText(input.title);
      if (catalogId === null || title === null) return null;
      const existing = items.find((item2) => item2.catalogId === catalogId);
      if (existing !== void 0) return { ...existing };
      const item = { catalogId, title, addedAt: now().toISOString() };
      items.push(item);
      persist();
      writeClientLog("info", "online.wishlist.add", { count: items.length });
      return { ...item };
    },
    remove(catalogId) {
      const id = normalizeText(catalogId);
      if (id === null) return false;
      const index = items.findIndex((item) => item.catalogId === id);
      if (index === -1) return false;
      items.splice(index, 1);
      persist();
      writeClientLog("info", "online.wishlist.remove", { count: items.length });
      return true;
    },
    isWishlisted(catalogId) {
      const id = normalizeText(catalogId);
      if (id === null) return false;
      return items.some((item) => item.catalogId === id);
    }
  };
}

// src/client/views/online-format.ts
function parseOnlineSearch(raw) {
  const trimmed = String(raw ?? "").trim();
  if (trimmed === "") {
    return { mode: "empty", formatHint: false };
  }
  if (/^[A-Za-z0-9]{8}$/.test(trimmed)) {
    return { mode: "code", code: trimmed.toUpperCase(), formatHint: false };
  }
  return {
    mode: "item",
    query: trimmed,
    formatHint: false
  };
}
function formatOnlineTime(iso) {
  if (iso === null || iso === void 0) return "";
  const trimmed = String(iso).trim();
  if (trimmed === "") return "";
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return "";
  const beijing = new Date(ms + 8 * 60 * 60 * 1e3);
  const pad = (value) => String(value).padStart(2, "0");
  return `${beijing.getUTCFullYear()}-${pad(beijing.getUTCMonth() + 1)}-${pad(beijing.getUTCDate())} ${pad(
    beijing.getUTCHours()
  )}:${pad(beijing.getUTCMinutes())}`;
}
function idleLoad() {
  return { status: "idle", data: null, meta: null, error: null };
}
function loadingLoad() {
  return { status: "loading", data: null, meta: null, error: null };
}
function startLoad(previous) {
  if (previous === void 0) return loadingLoad();
  return { status: "loading", data: previous.data, meta: previous.meta, error: null };
}
function successLoad(data, meta, empty) {
  return { status: empty ? "empty" : "ready", data, meta, error: null };
}
function failureLoad(previous, error, cached) {
  const fallback = cached ?? (previous !== void 0 && previous.data !== null && previous.meta !== null ? { data: previous.data, meta: previous.meta } : null);
  if (fallback !== null) {
    return { status: "stale", data: fallback.data, meta: fallback.meta, error };
  }
  return { status: "error", data: null, meta: null, error };
}
function initialSearchState(options) {
  return {
    mode: options?.mode ?? null,
    query: options?.query ?? "",
    formatHint: options?.formatHint ?? false,
    status: options?.status ?? "idle",
    results: options?.results ?? [],
    error: options?.error ?? null
  };
}
function initialOnlineState(options = {}) {
  return {
    section: options.section ?? "market",
    overview: options.overview ?? idleLoad(),
    marketCrop: options.marketCrop ?? "",
    market: options.market ?? {},
    selectedItem: options.selectedItem ?? null,
    shops: options.shops ?? idleLoad(),
    consign: options.consign ?? idleLoad(),
    blueprints: {
      query: options.blueprints?.query ?? "",
      page: options.blueprints?.page ?? 1,
      load: options.blueprints?.load ?? idleLoad()
    },
    blueprintDetail: {
      open: options.blueprintDetail?.open ?? false,
      id: options.blueprintDetail?.id ?? null,
      load: options.blueprintDetail?.load ?? idleLoad()
    },
    planet: {
      open: options.planet?.open ?? false,
      code: options.planet?.code ?? "",
      load: options.planet?.load ?? idleLoad()
    },
    marketSearch: initialSearchState(options.marketSearch ?? options.search),
    shopsSearch: initialSearchState(options.shopsSearch),
    wishlist: options.wishlist ?? [],
    wishlistCheck: {
      running: options.wishlistCheck?.running ?? false,
      items: options.wishlistCheck?.items ?? {},
      summary: options.wishlistCheck?.summary ?? null
    },
    thumbnailFailed: options.thumbnailFailed ?? {},
    copyFeedback: options.copyFeedback ?? null
  };
}
function defaultCrop(overview) {
  const data = overview.data;
  if (data === null || data.crops.length === 0) return "";
  return data.crops[0];
}
function openPlanetState(planet, rawCode) {
  const code = String(rawCode ?? "").trim().toUpperCase();
  if (code === "") return planet;
  const same = planet.code === code;
  const keep = same && (planet.load.status === "ready" || planet.load.status === "empty" || planet.load.status === "loading");
  return {
    open: true,
    code,
    load: keep ? planet.load : idleLoad()
  };
}
function applyPlanetOpen(state2, rawCode) {
  return {
    ...state2,
    planet: openPlanetState(state2.planet, rawCode),
    blueprintDetail: { ...state2.blueprintDetail, open: false },
    copyFeedback: null
  };
}
function emptySearchState() {
  return { mode: null, query: "", formatHint: false, status: "idle", results: [], error: null };
}
function searchFor(state2, section) {
  return section === "market" ? state2.marketSearch : state2.shopsSearch;
}
function withSearch(state2, section, search) {
  return section === "market" ? { ...state2, marketSearch: search } : { ...state2, shopsSearch: search };
}
function closeDetails(state2) {
  return {
    ...state2,
    planet: state2.planet.open ? { ...state2.planet, open: false } : state2.planet,
    blueprintDetail: state2.blueprintDetail.open ? { ...state2.blueprintDetail, open: false } : state2.blueprintDetail
  };
}
function itemSelectSection(section) {
  return section === "consign" ? "consign" : "shops";
}
function reduceOnlineView(state2, action) {
  switch (action.type) {
    case "section/change": {
      if (action.section === state2.section) return state2;
      const marketCrop = action.section === "market" && state2.marketCrop === "" ? defaultCrop(state2.overview) : state2.marketCrop;
      return {
        ...state2,
        section: action.section,
        marketCrop,
        copyFeedback: null,
        planet: state2.planet.open ? { ...state2.planet, open: false } : state2.planet,
        blueprintDetail: state2.blueprintDetail.open ? { ...state2.blueprintDetail, open: false } : state2.blueprintDetail
      };
    }
    case "overview/start":
      return { ...state2, overview: startLoad(state2.overview) };
    case "overview/success": {
      const overview = successLoad(action.data, action.meta, false);
      const marketCrop = state2.marketCrop === "" && state2.section === "market" ? defaultCrop(overview) : state2.marketCrop;
      return { ...state2, overview, marketCrop };
    }
    case "overview/failure":
      return {
        ...state2,
        overview: failureLoad(state2.overview, action.error, action.cached)
      };
    case "market/crop":
      return state2.marketCrop === action.crop ? state2 : { ...state2, marketCrop: action.crop };
    case "market/start":
      return {
        ...state2,
        market: {
          ...state2.market,
          [action.crop]: startLoad(state2.market[action.crop])
        }
      };
    case "market/success": {
      const data = action.data;
      const load = successLoad(data, data.meta, data.quotes.length === 0);
      return { ...state2, market: { ...state2.market, [action.crop]: load } };
    }
    case "market/failure":
      return {
        ...state2,
        market: {
          ...state2.market,
          [action.crop]: failureLoad(
            state2.market[action.crop],
            action.error,
            action.cached ? { data: action.cached, meta: action.cached.meta } : void 0
          )
        }
      };
    case "shops/start": {
      const same = state2.selectedItem !== null && state2.selectedItem.catalogId === action.item.catalogId;
      return {
        ...state2,
        selectedItem: action.item,
        shops: startLoad(same ? state2.shops : void 0),
        consign: same ? state2.consign : idleLoad()
      };
    }
    case "shops/success": {
      if (state2.selectedItem !== null && state2.selectedItem.catalogId !== action.data.item.catalogId) {
        return state2;
      }
      const data = action.data;
      return {
        ...state2,
        shops: successLoad(data, data.meta, data.stores.length === 0)
      };
    }
    case "shops/failure": {
      if (state2.selectedItem !== null && state2.selectedItem.catalogId !== action.catalogId) {
        return state2;
      }
      return {
        ...state2,
        shops: failureLoad(
          state2.shops,
          action.error,
          action.cached ? { data: action.cached, meta: action.cached.meta } : void 0
        )
      };
    }
    case "consign/start": {
      const same = state2.selectedItem !== null && state2.selectedItem.catalogId === action.item.catalogId;
      return {
        ...state2,
        selectedItem: action.item,
        consign: startLoad(same ? state2.consign : void 0),
        shops: same ? state2.shops : idleLoad()
      };
    }
    case "consign/success": {
      if (state2.selectedItem !== null && state2.selectedItem.catalogId !== action.data.item.catalogId) {
        return state2;
      }
      const data = action.data;
      return {
        ...state2,
        consign: successLoad(data, data.meta, data.listings.length === 0)
      };
    }
    case "consign/failure": {
      if (state2.selectedItem !== null && state2.selectedItem.catalogId !== action.catalogId) {
        return state2;
      }
      return {
        ...state2,
        consign: failureLoad(
          state2.consign,
          action.error,
          action.cached ? { data: action.cached, meta: action.cached.meta } : void 0
        )
      };
    }
    case "blueprints/start": {
      const same = state2.blueprints.query === action.query && state2.blueprints.page === action.page;
      return {
        ...state2,
        blueprints: {
          query: action.query,
          page: action.page,
          load: startLoad(same ? state2.blueprints.load : void 0)
        }
      };
    }
    case "blueprints/success": {
      if (state2.blueprints.query !== action.query || state2.blueprints.page !== action.page) {
        return state2;
      }
      const data = action.data;
      return {
        ...state2,
        blueprints: {
          query: action.query,
          page: action.page,
          load: successLoad(data, data.meta, data.items.length === 0)
        }
      };
    }
    case "blueprints/failure": {
      if (state2.blueprints.query !== action.query || state2.blueprints.page !== action.page) {
        return state2;
      }
      return {
        ...state2,
        blueprints: {
          query: action.query,
          page: action.page,
          load: failureLoad(
            state2.blueprints.load,
            action.error,
            action.cached ? { data: action.cached, meta: action.cached.meta } : void 0
          )
        }
      };
    }
    case "blueprint/open": {
      const same = state2.blueprintDetail.id === action.id;
      const keep = same && (state2.blueprintDetail.load.status === "ready" || state2.blueprintDetail.load.status === "loading" || state2.blueprintDetail.load.status === "stale" || state2.blueprintDetail.load.status === "error");
      return {
        ...state2,
        planet: state2.planet.open ? { ...state2.planet, open: false } : state2.planet,
        blueprintDetail: {
          open: true,
          id: action.id,
          load: keep ? state2.blueprintDetail.load : idleLoad()
        }
      };
    }
    case "blueprint/start": {
      if (state2.blueprintDetail.id !== null && state2.blueprintDetail.id !== action.id) {
        return state2;
      }
      return {
        ...state2,
        blueprintDetail: {
          open: true,
          id: action.id,
          load: startLoad(state2.blueprintDetail.id === action.id ? state2.blueprintDetail.load : void 0)
        }
      };
    }
    case "blueprint/success": {
      if (state2.blueprintDetail.id !== null && state2.blueprintDetail.id !== action.id) {
        return state2;
      }
      return {
        ...state2,
        blueprintDetail: {
          open: true,
          id: action.id,
          load: successLoad(action.data, action.meta, false)
        }
      };
    }
    case "blueprint/failure": {
      if (state2.blueprintDetail.id !== null && state2.blueprintDetail.id !== action.id) {
        return state2;
      }
      return {
        ...state2,
        blueprintDetail: {
          open: state2.blueprintDetail.open,
          id: action.id,
          load: failureLoad(state2.blueprintDetail.load, action.error, action.cached)
        }
      };
    }
    case "blueprint/close":
      return state2.blueprintDetail.open ? { ...state2, blueprintDetail: { ...state2.blueprintDetail, open: false } } : state2;
    case "blueprints/clear":
      return {
        ...state2,
        blueprints: {
          query: "",
          page: 1,
          load: idleLoad()
        },
        blueprintDetail: state2.blueprintDetail.open ? { ...state2.blueprintDetail, open: false } : state2.blueprintDetail
      };
    case "blueprint/thumbnail-fail": {
      if (state2.thumbnailFailed[action.blueprintId] === true) return state2;
      return {
        ...state2,
        thumbnailFailed: { ...state2.thumbnailFailed, [action.blueprintId]: true }
      };
    }
    case "search/submit": {
      const section = action.section ?? "market";
      const trimmed = String(action.raw ?? "").trim();
      const parsed = action.forceItem ? {
        mode: trimmed === "" ? "empty" : "item",
        query: trimmed,
        formatHint: false
      } : parseOnlineSearch(action.raw);
      if (parsed.mode === "code") {
        const code = parsed.code ?? "";
        const closed = closeDetails(state2);
        return applyPlanetOpen(
          withSearch(closed, section, {
            mode: "code",
            query: code,
            formatHint: false,
            status: "ready",
            results: [],
            error: null
          }),
          code
        );
      }
      const query = parsed.query ?? "";
      if (parsed.mode === "empty" || query === "") {
        return withSearch(closeDetails(state2), section, emptySearchState());
      }
      return withSearch(closeDetails(state2), section, {
        mode: "item",
        query,
        formatHint: false,
        status: "loading",
        results: [],
        error: null
      });
    }
    case "search/success": {
      const section = action.section ?? "market";
      const search = searchFor(state2, section);
      if (search.query !== action.query) return state2;
      return withSearch(state2, section, {
        ...search,
        status: "ready",
        results: action.results,
        error: null
      });
    }
    case "search/failure": {
      const section = action.section ?? "market";
      const search = searchFor(state2, section);
      if (search.query !== action.query) return state2;
      return withSearch(state2, section, {
        ...search,
        status: "error",
        results: [],
        error: action.error
      });
    }
    case "search/clear": {
      const search = searchFor(state2, action.section);
      const alreadyNeutral = search.mode === null && search.query === "" && search.status === "idle" && search.results.length === 0 && search.error === null && !state2.planet.open && !state2.blueprintDetail.open;
      if (alreadyNeutral) return state2;
      return withSearch(closeDetails(state2), action.section, emptySearchState());
    }
    case "item/select": {
      const item = action.item;
      if (!item.available) return state2;
      const sourceSection = action.fromSection ?? state2.section;
      const same = state2.selectedItem !== null && state2.selectedItem.catalogId === item.catalogId;
      const currentSearch = sourceSection === "market" ? "market" : sourceSection === "shops" ? "shops" : null;
      let market = state2.market;
      let marketCrop = state2.marketCrop;
      if (item.isCrop) {
        marketCrop = item.title;
        const existing = state2.market[item.title];
        if (existing === void 0 || existing.status !== "ready" && existing.status !== "empty" && existing.status !== "loading") {
          market = { ...state2.market, [item.title]: idleLoad() };
        }
      }
      let next = {
        ...state2,
        selectedItem: item,
        section: itemSelectSection(sourceSection),
        shops: same ? state2.shops : idleLoad(),
        consign: same ? state2.consign : idleLoad(),
        market,
        marketCrop,
        planet: state2.planet.open ? { ...state2.planet, open: false } : state2.planet,
        blueprintDetail: state2.blueprintDetail.open ? { ...state2.blueprintDetail, open: false } : state2.blueprintDetail
      };
      if (currentSearch !== null) {
        next = withSearch(next, currentSearch, emptySearchState());
      }
      return next;
    }
    case "item/clear": {
      const hasItem = state2.selectedItem !== null;
      const currentSearch = state2.section === "market" ? state2.marketSearch : state2.section === "shops" ? state2.shopsSearch : null;
      const searchActive = currentSearch !== null && (currentSearch.mode !== null || currentSearch.query !== "" || currentSearch.status !== "idle" || currentSearch.results.length > 0 || currentSearch.error !== null);
      if (!hasItem && !searchActive && !state2.planet.open && !state2.blueprintDetail.open) {
        return state2;
      }
      let next = {
        ...state2,
        selectedItem: hasItem ? null : state2.selectedItem,
        shops: hasItem ? idleLoad() : state2.shops,
        consign: hasItem ? idleLoad() : state2.consign,
        copyFeedback: hasItem ? null : state2.copyFeedback
      };
      next = closeDetails(next);
      if (state2.section === "market") {
        next = withSearch(next, "market", emptySearchState());
      } else if (state2.section === "shops") {
        next = withSearch(next, "shops", emptySearchState());
      }
      return next;
    }
    case "planet/open":
      return applyPlanetOpen(state2, action.code);
    case "planet/start": {
      if (state2.planet.code !== action.code && state2.planet.code !== "") return state2;
      return {
        ...state2,
        planet: {
          open: state2.planet.open || state2.planet.code === action.code,
          code: action.code,
          load: startLoad(state2.planet.code === action.code ? state2.planet.load : void 0)
        }
      };
    }
    case "planet/success": {
      if (state2.planet.code !== action.code) return state2;
      const found = action.data.found !== false;
      return {
        ...state2,
        planet: {
          ...state2.planet,
          open: true,
          load: successLoad(action.data, action.meta, !found)
        }
      };
    }
    case "planet/failure": {
      if (state2.planet.code !== action.code) return state2;
      return {
        ...state2,
        planet: {
          ...state2.planet,
          load: failureLoad(state2.planet.load, action.error, action.cached)
        }
      };
    }
    case "planet/close":
      return state2.planet.open ? { ...state2, planet: { ...state2.planet, open: false } } : state2;
    case "wishlist/sync": {
      const keep = new Set(action.items.map((item) => item.catalogId));
      const items = {};
      for (const [catalogId, entry] of Object.entries(state2.wishlistCheck.items)) {
        if (keep.has(catalogId)) items[catalogId] = entry;
      }
      return {
        ...state2,
        wishlist: action.items,
        wishlistCheck: { ...state2.wishlistCheck, items }
      };
    }
    case "wishlist/add": {
      if (state2.wishlist.some((item) => item.catalogId === action.item.catalogId)) return state2;
      return { ...state2, wishlist: [...state2.wishlist, action.item] };
    }
    case "wishlist/remove": {
      if (!state2.wishlist.some((item) => item.catalogId === action.catalogId)) return state2;
      const items = { ...state2.wishlistCheck.items };
      delete items[action.catalogId];
      return {
        ...state2,
        wishlist: state2.wishlist.filter((item) => item.catalogId !== action.catalogId),
        wishlistCheck: { ...state2.wishlistCheck, items }
      };
    }
    case "wishlist/check-start": {
      const items = { ...state2.wishlistCheck.items };
      for (const catalogId of action.catalogIds) {
        const previous = items[catalogId];
        items[catalogId] = {
          catalogId,
          status: "pending",
          shopsCount: previous?.shopsCount ?? 0,
          consignCount: previous?.consignCount ?? 0,
          error: previous?.error ?? null,
          checkedAt: previous?.checkedAt ?? null,
          shops: previous?.shops ?? [],
          consign: previous?.consign ?? []
        };
      }
      return {
        ...state2,
        wishlistCheck: { running: true, items, summary: null }
      };
    }
    case "wishlist/check-item": {
      if (!state2.wishlist.some((item) => item.catalogId === action.catalogId)) return state2;
      return {
        ...state2,
        wishlistCheck: {
          ...state2.wishlistCheck,
          items: {
            ...state2.wishlistCheck.items,
            [action.catalogId]: {
              catalogId: action.catalogId,
              status: action.status,
              shopsCount: action.shopsCount,
              consignCount: action.consignCount,
              error: action.error,
              checkedAt: action.checkedAt,
              shops: action.shops ?? [],
              consign: action.consign ?? []
            }
          }
        }
      };
    }
    case "wishlist/check-done":
      return {
        ...state2,
        wishlistCheck: {
          ...state2.wishlistCheck,
          running: false,
          summary: action.summary
        }
      };
    case "copy/result":
      return {
        ...state2,
        copyFeedback: {
          ok: action.ok,
          message: action.ok ? "\u5DF2\u590D\u5236\u661F\u7A7A\u7801" : "\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u590D\u5236\u661F\u7A7A\u7801"
        }
      };
    default:
      return state2;
  }
}
function onlinePendingLoads(active, state2) {
  const pending = {
    overview: false,
    market: null,
    shops: null,
    consign: null,
    blueprints: null,
    blueprint: null,
    planet: null
  };
  if (!active) return pending;
  if (state2.overview.status === "idle") pending.overview = true;
  if (state2.section === "market" && state2.marketCrop !== "") {
    const load = state2.market[state2.marketCrop];
    if (load === void 0 || load.status === "idle") pending.market = state2.marketCrop;
  }
  const item = state2.selectedItem;
  if (item !== null && item.available) {
    if (state2.section === "shops" && state2.shops.status === "idle") pending.shops = item;
    if (state2.section === "consign" && state2.consign.status === "idle") pending.consign = item;
  }
  if (state2.section === "blueprints" && !state2.blueprintDetail.open && state2.blueprints.load.status === "idle") {
    pending.blueprints = { query: state2.blueprints.query, page: state2.blueprints.page };
  }
  if (state2.blueprintDetail.open && state2.blueprintDetail.id !== null && state2.blueprintDetail.load.status === "idle") {
    pending.blueprint = state2.blueprintDetail.id;
  }
  if (state2.planet.open && state2.planet.code !== "" && state2.planet.load.status === "idle") {
    pending.planet = state2.planet.code;
  }
  return pending;
}
function onlineRefreshTargets(state2) {
  const targets = [{ kind: "overview" }];
  switch (state2.section) {
    case "market":
      if (state2.marketCrop !== "") targets.push({ kind: "market", crop: state2.marketCrop });
      break;
    case "shops":
      if (state2.selectedItem !== null && state2.selectedItem.available) {
        targets.push({ kind: "shops", item: state2.selectedItem });
      }
      break;
    case "consign":
      if (state2.selectedItem !== null && state2.selectedItem.available) {
        targets.push({ kind: "consign", item: state2.selectedItem });
      }
      break;
    case "blueprints":
      targets.push({ kind: "blueprints", query: state2.blueprints.query, page: state2.blueprints.page });
      break;
    case "wishlist":
      targets.push({ kind: "wishlist" });
      break;
  }
  if (state2.planet.open && state2.planet.code !== "") {
    targets.push({ kind: "planet", code: state2.planet.code });
  }
  if (state2.blueprintDetail.open && state2.blueprintDetail.id !== null) {
    targets.push({ kind: "blueprint", id: state2.blueprintDetail.id });
  }
  return targets;
}

// src/client/views/OnlineView.tsx
var import_jsx_runtime20 = require("react/jsx-runtime");
function applyItemSelectTransition(currentSection, item, requestSection, dispatch) {
  if (!item.available) return;
  const target = itemSelectSection(currentSection);
  if (target !== currentSection) requestSection(target, "nav");
  dispatch({ type: "item/select", item, fromSection: currentSection });
}
function logOnlineSectionChange(from, to, source = "nav") {
  writeClientLog("info", "online.view.section.change", { from, to });
  writeClientLog("info", "online.section.change", { from, to, source });
}
function logOnlineSearch(parsed, resultCount) {
  writeClientLog("info", "online.view.search", {
    mode: parsed.mode,
    formatHint: parsed.formatHint,
    resultCount
  });
}
function logOnlineSearchSubmit(section, mode, hasValue, found) {
  const fields = {
    section,
    mode,
    hasValue
  };
  if (found !== void 0) fields.found = found;
  writeClientLog("info", "online.search.submit", fields);
}
function logOnlineSearchClear(section, source) {
  writeClientLog("info", "online.search.clear", { section, source });
}
function logOnlineSearchCodeFallback(section) {
  writeClientLog("info", "online.search.code_fallback", { section, offered: true });
}
function logOnlineLoadPending(section, targets) {
  writeClientLog("info", "online.load.pending", { section, targets });
}
function logOnlineDetailChangeCode(focusedSearch) {
  writeClientLog("info", "online.detail.change_code", {
    closed: true,
    section: "market",
    focusedSearch
  });
}
function logOnlineItemOpen(available, isCrop) {
  writeClientLog("info", "online.view.item.open", { available, isCrop });
}
function logOnlineWishlistStart(count) {
  writeClientLog("info", "online.view.wishlist.check.start", { count });
}
function logOnlineWishlistDone(summary) {
  writeClientLog("info", "online.view.wishlist.check.done", {
    ok: summary.ok,
    empty: summary.empty,
    failed: summary.failed
  });
}
function logOnlineCopy(ok) {
  writeClientLog("info", "online.view.copy", { ok });
}
function logOnlinePlanetNotFound() {
  writeClientLog("info", "online.view.planet.notfound", {});
}
function logOnlineThumbnailFallback(blueprintId) {
  writeClientLog("info", "online.view.blueprint.thumbnail.fallback", { blueprintId });
}
var ONLINE_SECTIONS = [
  { id: "market", label: "\u661F\u6D77\u83DC\u5E02" },
  { id: "shops", label: "\u683C\u8FDE\u5546\u5E97" },
  { id: "consign", label: "\u5BC4\u552E" },
  { id: "blueprints", label: "\u661F\u84DD\u56FE" },
  { id: "wishlist", label: "\u5FC3\u613F\u8E72\u8D27" }
];
var SOURCE_DISCLAIMER = "\u6570\u636E\u6765\u81EA\u661F\u5E03\u7EC8\u7AEF\uFF08xbgdtool.com\uFF09\uFF0C\u73A9\u5BB6\u793E\u533A\u6574\u7406\uFF0C\u975E\u5B98\u65B9";
var CODE_DISCLAIMER = "\u661F\u7A7A\u7801\u53EF\u80FD\u5DF2\u88AB\u4E3B\u4EBA\u5173\u95ED";
var NETWORK_ERROR = { kind: "network", message: "\u65E0\u6CD5\u8FDE\u63A5\u5230\u63D2\u4EF6\u670D\u52A1" };
function errorHeading(kind) {
  switch (kind) {
    case "invalid":
      return "\u8BF7\u6C42\u53C2\u6570\u6709\u8BEF";
    case "not-mapped":
      return "\u6682\u65E0\u5E02\u96C6\u6570\u636E";
    case "not-found":
      return "\u672A\u627E\u5230\u76F8\u5173\u5185\u5BB9";
    default:
      return "\u65E0\u6CD5\u8FDE\u63A5";
  }
}
function describeUnknown(value) {
  if (value === null || value === void 0) return "\u2014";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    const parts = value.map(describeUnknown).filter((part) => part !== "\u2014");
    return parts.length === 0 ? "\u2014" : parts.join("\u3001");
  }
  if (typeof value === "object") {
    const record = value;
    for (const key of ["title", "name", "label", "text", "item", "code"]) {
      const nested = record[key];
      if (typeof nested === "string" && nested !== "") return nested;
      if (typeof nested === "number") return String(nested);
    }
    const onlineItemId = record.onlineItemId;
    if (typeof onlineItemId === "number" || typeof onlineItemId === "string" && onlineItemId !== "") {
      return String(onlineItemId);
    }
    return "\u2014";
  }
  return String(value);
}
function listItems(value) {
  if (value === null || value === void 0) return [];
  if (Array.isArray(value)) {
    return value.map(describeUnknown).filter((part) => part !== "\u2014");
  }
  return [describeUnknown(value)];
}
function itemEntryLabel(entry) {
  if (entry !== null && typeof entry === "object") {
    const record = entry;
    if (typeof record.title === "string" && record.title !== "") return record.title;
    if (typeof record.onlineItemId === "number" || typeof record.onlineItemId === "string" && record.onlineItemId !== "") {
      return String(record.onlineItemId);
    }
    return "\u672A\u77E5\u7269\u54C1";
  }
  return describeUnknown(entry);
}
function consignEntryLabel(entry) {
  const label = itemEntryLabel(entry);
  if (entry !== null && typeof entry === "object") {
    const price = entry.price;
    if (typeof price === "number") return `${label} \xB7 ${price}`;
  }
  return label;
}
function planetPriceEntries(prices) {
  if (Array.isArray(prices)) {
    return prices.map((entry) => {
      if (entry !== null && typeof entry === "object") {
        const record = entry;
        return {
          crop: typeof record.crop === "string" ? record.crop : describeUnknown(record.crop),
          price: record.price,
          updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : null,
          source: typeof record.source === "string" ? record.source : null
        };
      }
      return { crop: describeUnknown(entry), price: null, updatedAt: null, source: null };
    });
  }
  if (prices !== null && typeof prices === "object") {
    return Object.entries(prices).map(([crop, price]) => ({
      crop,
      price,
      updatedAt: null,
      source: null
    }));
  }
  return [];
}
function priceText2(price) {
  if (price === null || price === void 0 || price === "") return "\u2014";
  if (typeof price === "number" || typeof price === "string") return String(price);
  return "\u2014";
}
function thumbFallback(blueprintId) {
  return /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
    "span",
    {
      className: "pp-online-thumb pp-online-thumb-fallback",
      "data-online-thumb-placeholder": blueprintId,
      children: "\u6682\u65E0\u7F29\u7565\u56FE"
    }
  );
}
function mergeStores(base, next) {
  const merged = [];
  const seen = /* @__PURE__ */ new Set();
  for (const store of [...base, ...next]) {
    if (seen.has(store.code)) continue;
    seen.add(store.code);
    merged.push(store);
  }
  return merged;
}
function storeRefLabel(ref) {
  if (typeof ref.title === "string" && ref.title !== "") return ref.title;
  if (ref.onlineItemId !== null && ref.onlineItemId !== void 0) {
    return String(ref.onlineItemId);
  }
  return "\u672A\u77E5\u7269\u54C1";
}
function shelfPriceText(price) {
  if (!price || typeof price.amount !== "number" || typeof price.currency !== "string") return null;
  if (price.currency.includes("\u53CB\u90BB\u670D\u9970\u5E01")) return null;
  if (price.currency === "\u788E\u94B1") return `\uFFE5${price.amount}`;
  return `${price.amount} ${price.currency}`;
}
function OnlineStyles() {
  const css = `
.pp-online-root{flex:1 1 auto;min-height:0;height:auto;overflow-y:auto;overflow-x:hidden;padding:4px 14px 22px;
  display:flex;flex-direction:column;gap:10px;color:${C.cream};scrollbar-width:thin;
  scrollbar-color:rgba(211,188,142,.4) transparent;}
.pp-online-root::-webkit-scrollbar{width:6px;}
.pp-online-root::-webkit-scrollbar-thumb{background:rgba(211,188,142,.35);border-radius:99px;}
.pp-online-root>*{flex:0 0 auto;}
.pp-online-root *{box-sizing:border-box;}
.pp-online-overview,.pp-online-panel,.pp-online-search-results{background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  color:${C.ink};border-radius:18px;border:1px solid rgba(211,188,142,.9);padding:14px;box-shadow:0 8px 22px rgba(6,12,24,.28);}
.pp-online-overview-row,.pp-online-head-row{display:flex;align-items:center;gap:8px;margin-bottom:10px;}
.pp-online-title{font-size:13px;font-weight:800;letter-spacing:.06em;}
.pp-online-overview-row .pp-online-refresh,.pp-online-head-row button{margin-left:auto;}
.pp-online-btn{appearance:none;border:1px solid rgba(181,119,49,.35);border-radius:99px;padding:6px 12px;font-size:11.5px;
  font-weight:700;color:${C.ink};background:rgba(245,200,75,.22);cursor:pointer;}
.pp-online-btn:disabled{opacity:.45;cursor:default;}
.pp-online-btn.small{padding:4px 9px;font-size:11px;}
.pp-online-facts{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:12px;line-height:1.6;}
.pp-online-fact strong{font-weight:800;}
.pp-online-note{margin-top:6px;font-size:11.5px;color:${C.inkSoft};line-height:1.6;}
.pp-online-search{display:flex;gap:8px;align-items:center;}
.pp-online-search form{display:flex;gap:8px;flex:1;min-width:0;}
.pp-online-input{flex:1;min-width:0;border-radius:12px;border:1px solid rgba(181,119,49,.35);background:${C.paper};
  color:${C.ink};font-size:12px;padding:9px 11px;outline:none;}
.pp-online-input:focus{border-color:${C.gold};box-shadow:0 0 0 3px rgba(245,200,75,.22);}
.pp-online-nav{display:flex;gap:6px;flex-wrap:wrap;}
.pp-online-nav-btn{appearance:none;border:1px solid rgba(211,188,142,.4);border-radius:99px;padding:7px 12px;
  font-size:12px;font-weight:700;color:rgba(251,243,226,.8);background:rgba(251,243,226,.06);cursor:pointer;}
.pp-online-nav-btn[data-active="true"]{color:#3A2E22;background:linear-gradient(180deg,#FFDD7A,${C.gold});
  border-color:rgba(181,119,49,.45);}
.pp-online-disclaimer{display:flex;flex-direction:column;gap:2px;font-size:10.5px;line-height:1.5;
  color:rgba(251,243,226,.62);padding:0 2px;}
.pp-online-content{display:flex;flex-direction:column;gap:10px;}
.pp-online-panel h3,.pp-online-search-results h3{margin:0;font-size:13px;font-weight:800;}
.pp-online-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;}
.pp-online-chip{appearance:none;border:1px solid rgba(181,119,49,.3);border-radius:99px;padding:5px 10px;
  font-size:11.5px;font-weight:700;color:${C.ink};background:rgba(27,43,74,.055);cursor:pointer;}
.pp-online-chip[data-active="true"]{background:linear-gradient(180deg,#FFE9A8,${C.gold});border-color:rgba(181,119,49,.5);}
.pp-online-quotes,.pp-online-stores,.pp-online-listings,.pp-online-blueprints,.pp-online-wishes,.pp-online-results{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;}
.pp-online-quote,.pp-online-store,.pp-online-listing,.pp-online-wish,.pp-online-result{padding:9px 10px;border-radius:12px;
  background:rgba(27,43,74,.055);border:1px dashed rgba(181,119,49,.3);font-size:11.5px;line-height:1.6;}
.pp-online-quote{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;}
.pp-online-code{appearance:none;border:none;background:none;padding:0;cursor:pointer;font-weight:800;color:${C.blue};
  font-size:12px;text-decoration:underline;text-underline-offset:2px;}
.pp-online-price{font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums;}
.pp-online-muted{color:${C.inkSoft};}
.pp-online-tops{margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.pp-online-empty{padding:14px 4px;font-size:12px;color:${C.inkSoft};text-align:center;}
.pp-online-loading{display:flex;align-items:center;gap:8px;padding:14px 4px;font-size:12px;color:${C.inkSoft};}
.pp-online-error{padding:10px 12px;border-radius:12px;background:rgba(225,98,74,.1);border:1px solid rgba(225,98,74,.32);
  color:#9C3524;font-size:12px;line-height:1.6;display:flex;flex-direction:column;gap:6px;align-items:flex-start;}
.pp-online-stale{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 10px;border-radius:12px;
  background:rgba(245,200,75,.16);border:1px solid rgba(181,119,49,.28);color:#8A4B1E;font-size:11.5px;margin-bottom:8px;}
.pp-online-store-head,.pp-online-listing-head{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;margin-bottom:4px;}
.pp-online-shelves,.pp-online-others{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0 0;padding:0;list-style:none;}
.pp-online-shelf,.pp-online-other{padding:2px 8px;border-radius:99px;background:rgba(245,200,75,.18);
  border:1px solid rgba(181,119,49,.25);font-size:11px;color:${C.ink};}
.pp-online-blueprint{padding:10px;border-radius:12px;background:rgba(27,43,74,.055);
  border:1px dashed rgba(181,119,49,.3);}
.pp-online-blueprint-open{appearance:none;border:none;background:none;padding:0;cursor:pointer;display:flex;gap:10px;
  align-items:flex-start;text-align:left;width:100%;color:${C.ink};}
.pp-online-thumb{width:64px;height:48px;flex:none;border-radius:9px;object-fit:cover;background:rgba(27,43,74,.1);
  border:1px solid rgba(181,119,49,.25);display:flex;align-items:center;justify-content:center;font-size:10px;
  color:${C.inkSoft};text-align:center;line-height:1.3;padding:3px;}
.pp-online-blueprint-main{min-width:0;flex:1;}
.pp-online-blueprint-title{font-size:12.5px;font-weight:800;}
.pp-online-blueprint-author{font-size:11px;color:${C.inkSoft};}
.pp-online-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;}
.pp-online-tag{padding:1px 7px;border-radius:99px;font-size:10.5px;background:rgba(143,211,232,.25);color:#2C5C74;}
.pp-online-summary{margin-top:5px;font-size:11.5px;line-height:1.6;}
.pp-online-stats{margin-top:6px;font-size:10.5px;color:${C.inkSoft};}
.pp-online-pager{display:flex;align-items:center;gap:10px;justify-content:center;margin-top:10px;font-size:11.5px;}
.pp-online-codes{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;}
.pp-online-planet-grid{display:grid;grid-template-columns:1fr;gap:6px;margin-top:8px;font-size:11.5px;line-height:1.6;}
.pp-online-planet-block{margin-top:8px;}
.pp-online-planet-block strong{display:block;font-size:11.5px;}
.pp-online-detail-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;}
.pp-online-detail-head .pp-online-copy{margin-left:auto;}
.pp-online-copy-feedback{font-size:11.5px;font-weight:700;margin-bottom:8px;}
.pp-online-copy-feedback[data-online-copy-feedback="ok"]{color:#3E7A46;}
.pp-online-copy-feedback[data-online-copy-feedback="fail"]{color:#9C3524;}
.pp-online-copy-toast{position:sticky;top:6px;z-index:6;align-self:center;margin:0;padding:6px 14px;border-radius:999px;
  background:rgba(255,253,246,.96);border:1px solid rgba(181,119,49,.28);box-shadow:0 4px 14px rgba(60,40,15,.18);
  backdrop-filter:blur(4px);}
.pp-online-copy-feedback.pp-online-copy-toast{margin-bottom:0;}
.pp-online-tabs-note{font-size:11px;color:${C.inkSoft};}

/* \u661F\u5E03\u8054\u52A8\u5E02\u573A\uFF1A\u591C\u7A7A\u91D1\u8FB9\u6982\u51B5\u3001\u5976\u6CB9\u7EB8\u8272\u5361\u7247\u3001\u5706\u6DA6\u56FE\u6807\u4E0E\u516C\u544A\u677F\u5F0F\u4FE1\u606F\u5C42\u7EA7 */
.pp-online-root{gap:14px;}
.pp-online-overview{position:relative;overflow:hidden;
  background:radial-gradient(circle at 86% -12%,rgba(245,200,75,.38),transparent 44%),
    radial-gradient(circle at 4% 120%,rgba(143,211,232,.3),transparent 42%),
    linear-gradient(145deg,#182947 0%,#20395D 48%,#3A3256 100%);
  color:${C.cream};border:1px solid rgba(255,224,150,.42);border-radius:24px;padding:16px;
  box-shadow:0 14px 34px rgba(4,10,22,.4),inset 0 1px 0 rgba(255,255,255,.14);}
.pp-online-overview::before{content:'';position:absolute;inset:0;pointer-events:none;
  background-image:radial-gradient(rgba(255,244,203,.7) 1px,transparent 1.2px),
    radial-gradient(rgba(255,244,203,.35) 1px,transparent 1.2px);
  background-size:32px 32px,54px 54px;background-position:4px 8px,18px 22px;opacity:.45;}
.pp-online-overview>*{position:relative;z-index:1;}
.pp-online-title{color:${C.cream};font-size:14px;}
.pp-online-facts{gap:8px;font-size:11.5px;}
.pp-online-fact{padding:6px 10px;border-radius:14px;background:rgba(255,253,246,.1);
  border:1px solid rgba(255,236,191,.18);color:#FFF6E0;font-weight:600;}
.pp-online-fact::before{content:'\u2726';margin-right:5px;color:${C.gold};font-size:10px;}
.pp-online-overview .pp-online-note{color:rgba(255,246,224,.78);}
.pp-online-panel,.pp-online-search-results{position:relative;overflow:hidden;
  background:linear-gradient(155deg,#FFFDF6 0%,#FAF1DC 55%,#F4E6C8 100%);
  border-radius:24px;border:1px solid rgba(211,188,142,.9);padding:16px;
  box-shadow:0 12px 26px rgba(6,12,24,.3),inset 0 1px 0 rgba(255,255,255,.9);}
.pp-online-panel::after,.pp-online-search-results::after{content:'';position:absolute;right:-44px;top:-52px;
  width:150px;height:150px;border-radius:50%;pointer-events:none;
  background:radial-gradient(circle,rgba(245,200,75,.22),transparent 70%);}
.pp-online-panel>*,.pp-online-search-results>*{position:relative;z-index:1;}
.pp-online-panel h3,.pp-online-search-results h3{font-size:15px;letter-spacing:.03em;}
.pp-online-subtitle{display:block;margin-top:3px;font-size:11px;color:${C.brown};}
.pp-online-head-row{align-items:flex-start;margin-bottom:12px;}
.pp-online-head-row .pp-online-btn{margin-left:auto;}
.pp-online-note{color:${C.inkSoft};}
.pp-online-disclaimer{padding:0 4px;}
.pp-online-btn{background:linear-gradient(180deg,#FFF7DF,#F4E4BC);box-shadow:0 2px 0 rgba(181,119,49,.18);
  transition:transform .16s ease,box-shadow .16s ease;}
.pp-online-btn:hover{transform:translateY(-1px);box-shadow:0 5px 12px rgba(57,34,10,.18);}
.pp-online-btn:disabled{transform:none;box-shadow:none;}
.pp-online-nav{gap:8px;}
.pp-online-nav-btn{display:inline-flex;align-items:center;gap:5px;padding:8px 13px;font-size:12.5px;
  background:rgba(251,243,226,.07);transition:background .16s ease,color .16s ease,transform .16s ease;}
.pp-online-nav-btn::before{content:'\u2726';font-size:10px;opacity:.7;}
.pp-online-nav-btn[data-online-section="shops"]::before{content:'\u2302';}
.pp-online-nav-btn[data-online-section="consign"]::before{content:'\u21C4';}
.pp-online-nav-btn[data-online-section="blueprints"]::before{content:'\u270E';}
.pp-online-nav-btn[data-online-section="wishlist"]::before{content:'\u2661';}
.pp-online-nav-btn[data-active="true"]::before{opacity:1;}
.pp-online-nav-btn:hover{background:rgba(251,243,226,.14);}
.pp-online-nav-btn[data-active="true"]{box-shadow:0 4px 12px rgba(4,10,22,.28);}
.pp-online-search{position:relative;}
div.pp-online-search{padding:5px;border-radius:99px;background:rgba(18,35,60,.55);
  border:1px solid rgba(255,236,191,.18);box-shadow:0 8px 20px rgba(4,10,22,.22);}
div.pp-online-search::before{content:'\u2315';font-size:16px;color:${C.gold};margin-left:8px;line-height:1;}
form.pp-online-search{padding:0;background:transparent;border:none;box-shadow:none;}
.pp-online-input{border-radius:14px;border:1px solid rgba(181,119,49,.3);
  background:linear-gradient(180deg,#FFFEFB,#FBF3E2);font-size:12px;padding:9px 12px;color:${C.ink};}
div.pp-online-search .pp-online-input{border-radius:99px;border-color:transparent;
  background:rgba(255,253,246,.1);color:#FFF6E0;}
div.pp-online-search .pp-online-input::placeholder{color:rgba(255,246,224,.55);}
div.pp-online-search .pp-online-input:focus{background:rgba(255,253,246,.16);
  border-color:rgba(255,236,191,.35);box-shadow:none;}
.pp-online-chips{gap:7px;}
.pp-online-chip{background:linear-gradient(180deg,#FFFDF6,#F7EBD2);
  transition:transform .14s ease,box-shadow .14s ease;}
.pp-online-chip[data-active="true"]{background:linear-gradient(180deg,#FFE9A8,${C.gold});
  box-shadow:0 3px 8px rgba(181,119,49,.18);}
.pp-online-crop-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px;}
.pp-online-crop{appearance:none;position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;
  padding:14px 10px 12px;border-radius:20px;border:1px solid rgba(181,119,49,.22);
  background:linear-gradient(160deg,#FFFEFB,#F7E9CB);color:${C.ink};cursor:pointer;text-align:center;
  box-shadow:0 4px 10px rgba(84,53,18,.08);transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease;}
.pp-online-crop:hover{transform:translateY(-2px);box-shadow:0 10px 18px rgba(84,53,18,.16);}
.pp-online-crop[data-active="true"]{border-color:${C.gold};background:linear-gradient(165deg,#FFF7DE,#FFE8A8);
  box-shadow:0 10px 22px rgba(181,119,49,.22),0 0 0 2px rgba(245,200,75,.24);}
.pp-online-crop[data-active="true"]::after{content:'';position:absolute;right:10px;top:10px;width:8px;height:8px;
  border-radius:50%;background:${C.coral};box-shadow:0 0 0 3px rgba(225,98,74,.15);}
.pp-online-crop-name{font-size:14px;font-weight:900;}
.pp-online-crop-price{font-size:14px;font-weight:900;color:${C.coral};font-variant-numeric:tabular-nums;}
.pp-online-crop-meta{font-size:10.5px;color:${C.inkSoft};line-height:1.45;}
.pp-online-market-summary{display:flex;align-items:center;gap:10px;margin:0 0 12px;padding:10px 12px;
  border-radius:16px;background:linear-gradient(90deg,rgba(143,211,232,.22),rgba(245,200,75,.16));
  border:1px solid rgba(143,211,232,.3);font-size:12px;line-height:1.5;}
.pp-online-icon{display:inline-flex;align-items:center;justify-content:center;flex:none;border-radius:50%;
  overflow:hidden;background:radial-gradient(circle at 35% 30%,#FFF9EA,#F2DBA6);
  border:1px solid rgba(181,119,49,.25);
  box-shadow:inset 0 1px 2px rgba(255,255,255,.7),0 3px 8px rgba(80,50,20,.12);font-weight:900;color:${C.brown};line-height:1;}
.pp-online-icon img{width:100%;height:100%;object-fit:cover;display:block;}
.pp-online-icon-sm{width:22px;height:22px;font-size:10px;}
.pp-online-icon-md{width:34px;height:34px;font-size:15px;}
.pp-online-icon-lg{width:58px;height:58px;font-size:25px;}
.pp-online-hot-item .pp-online-icon{width:18px;height:18px;font-size:9px;box-shadow:none;border-width:1px;}
.pp-online-quotes{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;}
.pp-online-quote{display:flex;flex-direction:column;gap:6px;padding:11px 12px;border-radius:16px;
  background:linear-gradient(160deg,#FFFEFB,#FBF2DE);border:1px solid rgba(181,119,49,.18);
  box-shadow:0 3px 8px rgba(84,53,18,.06);font-size:11.5px;line-height:1.5;}
.pp-online-quote-main{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.pp-online-quote-meta{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:10.5px;color:${C.inkSoft};}
.pp-online-code{border:1px solid rgba(85,106,208,.22);background:rgba(85,106,208,.08);padding:4px 9px;
  border-radius:10px;text-decoration:none;font-weight:900;color:${C.blue};font-size:12px;letter-spacing:.06em;
  font-variant-numeric:tabular-nums;cursor:pointer;}
.pp-online-price{color:${C.coral};}
.pp-online-price small{font-size:9.5px;font-weight:700;}
.pp-online-tops{padding:10px 12px;border-radius:16px;background:rgba(143,211,232,.12);
  border:1px dashed rgba(85,106,208,.25);font-size:11.5px;}
.pp-online-stores,.pp-online-listings,.pp-online-blueprints,.pp-online-results{gap:10px;}
.pp-online-store,.pp-online-listing,.pp-online-wish,.pp-online-result{padding:12px 13px;border-radius:18px;
  background:linear-gradient(160deg,#FFFEFB,#FAF0DB);border:1px solid rgba(181,119,49,.2);
  box-shadow:0 4px 10px rgba(84,53,18,.07);}
.pp-online-store-head,.pp-online-listing-head{gap:5px 10px;margin-bottom:6px;}
.pp-online-pill{display:inline-flex;align-items:center;padding:3px 9px;border-radius:99px;
  background:rgba(143,211,232,.22);border:1px solid rgba(85,106,208,.22);font-size:10.5px;font-weight:800;color:#2C5C74;}
.pp-online-store-block{display:flex;flex-direction:column;align-items:stretch;gap:4px;margin-top:6px;}
.pp-online-store-label{display:block;font-size:10.5px;font-weight:800;color:${C.inkSoft};padding-top:0;letter-spacing:.05em;}
.pp-online-shelves,.pp-online-others{gap:6px;margin:0;}
.pp-online-shelf,.pp-online-other,.pp-online-seed{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;
  border-radius:99px;background:linear-gradient(180deg,rgba(255,247,221,.95),rgba(245,224,177,.85));
  border:1px solid rgba(181,119,49,.25);font-size:11px;font-weight:700;color:${C.ink};line-height:1.5;}
.pp-online-seed{background:linear-gradient(180deg,rgba(224,246,231,.95),rgba(188,226,194,.85));
  border-color:rgba(87,145,97,.25);}
.pp-online-store .pp-online-shelves{display:grid;grid-template-columns:repeat(auto-fill,minmax(82px,1fr));gap:8px;
  margin:0;padding:0;list-style:none;}
.pp-online-store .pp-online-shelf,.pp-online-store .pp-online-seed{display:flex;flex-direction:column;align-items:center;
  justify-content:flex-start;gap:6px;min-width:0;padding:9px 5px 8px;border-radius:14px;text-align:center;
  font-size:10.5px;font-weight:800;line-height:1.3;white-space:normal;word-break:break-word;}
.pp-online-store .pp-online-shelf .pp-online-icon,.pp-online-store .pp-online-seed .pp-online-icon{width:56px;height:56px;
  font-size:22px;border-radius:16px;box-shadow:0 3px 8px rgba(80,50,20,.12);}
.pp-online-shelf-name{display:block;width:100%;min-height:2.6em;overflow-wrap:anywhere;color:inherit;}
.pp-online-shelf-price{display:block;width:100%;margin-top:-3px;font-size:10px;font-weight:700;
  line-height:1.25;color:${C.brown};white-space:nowrap;}
.pp-online-directory-summary{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;margin:2px 0 10px;
  padding:9px 12px;border-radius:14px;
  background:linear-gradient(90deg,rgba(143,211,232,.18),rgba(245,200,75,.14));font-size:11.5px;color:${C.ink};}
.pp-online-directory-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:9px;}
.pp-online-directory-search{flex:1 1 190px;min-width:140px;border-radius:14px;}
.pp-online-segment{display:inline-flex;gap:2px;padding:3px;border-radius:99px;background:rgba(27,43,74,.06);}
.pp-online-segment .pp-online-chip{border:none;padding:5px 10px;box-shadow:none;background:transparent;}
.pp-online-segment .pp-online-chip[data-active="true"]{background:linear-gradient(180deg,#FFDD7A,${C.gold});}
.pp-online-hot-section{margin-bottom:14px;}
.pp-online-section-label{display:flex;align-items:center;gap:7px;margin-bottom:7px;font-size:11.5px;
  font-weight:900;color:${C.inkSoft};letter-spacing:.04em;}
.pp-online-section-label::before{content:'';width:6px;height:6px;border-radius:50%;background:${C.gold};
  box-shadow:0 0 0 3px rgba(245,200,75,.16);}
.pp-online-hot-items{display:flex;gap:7px;overflow-x:auto;padding:2px 1px 5px;scrollbar-width:thin;}
.pp-online-hot-item{appearance:none;display:inline-flex;align-items:center;gap:6px;flex:none;padding:5px 10px 5px 6px;
  border-radius:99px;border:1px solid rgba(181,119,49,.25);background:linear-gradient(160deg,#FFFEFB,#F9EED4);
  font-size:11px;font-weight:700;color:${C.ink};cursor:pointer;box-shadow:0 2px 6px rgba(84,53,18,.06);
  transition:transform .16s ease,box-shadow .16s ease;}
.pp-online-hot-item:hover{transform:translateY(-1px);box-shadow:0 5px 12px rgba(84,53,18,.14);}
.pp-online-hot-item:disabled{opacity:.55;cursor:default;transform:none;box-shadow:none;}
.pp-online-hot-item small{font-size:10px;color:${C.inkSoft};font-weight:700;}
.pp-online-consign-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:9px;}
.pp-online-consign-card{appearance:none;position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:3px;
  padding:11px;border-radius:18px;border:1px solid rgba(181,119,49,.2);
  background:linear-gradient(160deg,#FFFEFB,#F8EBCE);color:${C.ink};text-align:left;cursor:pointer;
  box-shadow:0 3px 8px rgba(84,53,18,.06);transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease;}
.pp-online-consign-card:hover{transform:translateY(-2px);box-shadow:0 9px 18px rgba(84,53,18,.14);
  border-color:rgba(245,200,75,.8);}
.pp-online-consign-card:disabled{opacity:.6;cursor:default;transform:none;}
.pp-online-consign-name{font-size:12.5px;font-weight:900;line-height:1.35;}
.pp-online-consign-sub{font-size:10px;color:${C.inkSoft};}
.pp-online-consign-price{font-size:12px;font-weight:900;color:${C.coral};}
.pp-online-consign-count{font-size:10px;color:${C.inkSoft};font-weight:700;}
.pp-online-consign-unmapped{font-size:10px;color:${C.inkSoft};}
.pp-online-more-row{display:flex;justify-content:center;margin-top:12px;}
.pp-online-more{padding:8px 22px;}
.pp-online-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 9px;}
.pp-online-item-title{font-size:14px;font-weight:900;color:${C.ink};}
.pp-online-empty{display:flex;flex-direction:column;align-items:center;gap:4px;padding:22px 12px;
  border-radius:18px;border:1px dashed rgba(181,119,49,.35);background:rgba(255,253,246,.6);
  font-size:12px;color:${C.inkSoft};text-align:center;}
.pp-online-empty::before{content:'\u2727';font-size:18px;color:${C.goldDeep};}
.pp-online-loading{justify-content:center;padding:20px 8px;}
.pp-online-loading::before{content:'';width:14px;height:14px;flex:none;border-radius:50%;
  border:2px solid rgba(181,119,49,.25);border-top-color:${C.gold};animation:pp-online-spin .9s linear infinite;}
@keyframes pp-online-spin{to{transform:rotate(360deg);}}
.pp-online-stale{border-radius:14px;}
.pp-online-search-results{padding:16px;}
.pp-online-result{border-style:solid;}
`;
  return /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("style", { children: css });
}
function OnlineView(props) {
  const { active = true, api: injectedApi, wishlist: injectedWishlist, now } = props;
  const [state2, dispatch] = (0, import_react12.useReducer)(
    reduceOnlineView,
    void 0,
    () => props.initialState ?? initialOnlineState(
      props.initialSection === void 0 ? {} : { section: props.initialSection }
    )
  );
  const effectiveSection = props.section ?? state2.section;
  const { onSectionChange, hideNav } = props;
  const apiRef = (0, import_react12.useRef)(null);
  const wishlistRef = (0, import_react12.useRef)(null);
  const wishlistCheckKey = (0, import_react12.useRef)(null);
  const marketSearchInputRef = (0, import_react12.useRef)(null);
  const shopsSearchInputRef = (0, import_react12.useRef)(null);
  const blueprintSearchInputRef = (0, import_react12.useRef)(null);
  const shouldFocusMarketSearch = (0, import_react12.useRef)(false);
  const lastRequestedSection = (0, import_react12.useRef)(null);
  const lastControlledSection = (0, import_react12.useRef)(props.section);
  const detailChangeCodeLogPending = (0, import_react12.useRef)(false);
  const [marketInput, setMarketInput] = (0, import_react12.useState)(state2.marketSearch.query);
  const [shopsInput, setShopsInput] = (0, import_react12.useState)(state2.shopsSearch.query);
  const [blueprintInput, setBlueprintInput] = (0, import_react12.useState)(state2.blueprints.query);
  const [shopList, setShopList] = (0, import_react12.useState)(
    () => props.initialShopList ?? {
      status: "idle",
      stores: [],
      page: 1,
      hasMore: false,
      meta: null,
      error: null,
      loadedAt: null
    }
  );
  const [iconFailed, setIconFailed] = (0, import_react12.useState)({});
  const [consignQuery, setConsignQuery] = (0, import_react12.useState)("");
  const [consignCategory, setConsignCategory] = (0, import_react12.useState)("all");
  const [consignSort, setConsignSort] = (0, import_react12.useState)("hot");
  const shopListToken = (0, import_react12.useRef)(0);
  const clock = now ?? (() => Date.now());
  const getApi = () => {
    if (injectedApi !== void 0) return injectedApi;
    if (apiRef.current === null) {
      apiRef.current = createOnlineApiClient(now === void 0 ? {} : { now });
    }
    return apiRef.current;
  };
  const getWishlistStore = () => {
    if (injectedWishlist !== void 0) return injectedWishlist;
    if (wishlistRef.current === null) {
      wishlistRef.current = createOnlineWishlist(
        now === void 0 ? {} : { now: () => new Date(clock()) }
      );
    }
    return wishlistRef.current;
  };
  const markIconFailed = (url) => {
    setIconFailed((previous) => previous[url] === true ? previous : { ...previous, [url]: true });
  };
  const renderIcon = (label, icon, size = "md") => {
    if (typeof icon === "string" && icon !== "" && iconFailed[icon] !== true) {
      return /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: `pp-online-icon pp-online-icon-${size}`, children: /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("img", { src: icon, alt: "", loading: "lazy", onError: () => markIconFailed(icon) }) });
    }
    const fallback = String(label ?? "").trim().slice(0, 1) || "?";
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
      "span",
      {
        className: `pp-online-icon pp-online-icon-${size} pp-online-icon-fallback`,
        "aria-hidden": "true",
        children: fallback
      }
    );
  };
  const loadOverview = async (refresh) => {
    dispatch({ type: "overview/start" });
    let res;
    try {
      res = await getApi().overview(refresh ? { refresh: true } : void 0);
    } catch {
      res = { ok: false, error: NETWORK_ERROR };
    }
    if (res.ok) {
      dispatch({ type: "overview/success", data: res.overview, meta: res.meta });
    } else {
      const cached = res.cached;
      dispatch({
        type: "overview/failure",
        error: res.error,
        cached: cached === void 0 ? void 0 : { data: cached.overview, meta: cached.meta }
      });
    }
  };
  const loadMarket = async (crop, refresh) => {
    dispatch({ type: "market/start", crop });
    let res;
    try {
      res = await getApi().market(crop, refresh ? { refresh: true } : void 0);
    } catch {
      res = { ok: false, error: NETWORK_ERROR };
    }
    if (res.ok) {
      const data = {
        crop: res.crop,
        quotes: res.quotes,
        tops: res.tops,
        meta: res.meta
      };
      dispatch({ type: "market/success", crop, data });
    } else {
      const cached = res.cached;
      dispatch({
        type: "market/failure",
        crop,
        error: res.error,
        cached: cached === void 0 ? void 0 : {
          crop: cached.crop,
          quotes: cached.quotes,
          tops: cached.tops,
          meta: cached.meta
        }
      });
    }
  };
  const loadShops = async (item, refresh) => {
    dispatch({ type: "shops/start", item });
    let res;
    try {
      res = await getApi().shops(item.catalogId, refresh ? { refresh: true } : void 0);
    } catch {
      res = { ok: false, error: NETWORK_ERROR };
    }
    if (res.ok) {
      const data = { item: res.item, stores: res.stores, meta: res.meta };
      dispatch({ type: "shops/success", data });
    } else {
      const cached = res.cached;
      dispatch({
        type: "shops/failure",
        catalogId: item.catalogId,
        error: res.error,
        cached: cached === void 0 ? void 0 : { item: cached.item, stores: cached.stores, meta: cached.meta }
      });
    }
  };
  const loadShopList = async (page, refresh, append) => {
    const token = ++shopListToken.current;
    setShopList((previous) => ({ ...previous, status: "loading", error: null }));
    let res;
    try {
      res = await getApi().shops(void 0, {
        page,
        ...refresh ? { refresh: true } : {}
      });
    } catch {
      res = { ok: false, error: NETWORK_ERROR };
    }
    if (token !== shopListToken.current) return;
    if (res.ok) {
      setShopList((previous) => ({
        status: "ready",
        stores: append ? mergeStores(previous.stores, res.stores) : mergeStores([], res.stores),
        page: res.page ?? page,
        hasMore: res.hasMore === true,
        meta: res.meta,
        error: null,
        loadedAt: clock()
      }));
      return;
    }
    const cached = res.cached;
    setShopList((previous) => {
      const usePrevious = previous.stores.length > 0;
      const stores = usePrevious ? previous.stores : cached?.stores ?? [];
      const meta = usePrevious ? previous.meta : cached?.meta ?? null;
      const basePage = usePrevious ? previous.page : cached?.page ?? page;
      const hasMore = usePrevious ? previous.hasMore : cached?.hasMore === true;
      if (stores.length > 0 || meta !== null) {
        return {
          status: "stale",
          stores,
          page: basePage,
          hasMore,
          meta,
          error: res.error,
          loadedAt: usePrevious ? previous.loadedAt : null
        };
      }
      return {
        status: "error",
        stores: [],
        page,
        hasMore: false,
        meta: null,
        error: res.error,
        loadedAt: null
      };
    });
  };
  const loadConsign = async (item, refresh) => {
    dispatch({ type: "consign/start", item });
    let res;
    try {
      res = await getApi().consign(item.catalogId, refresh ? { refresh: true } : void 0);
    } catch {
      res = { ok: false, error: NETWORK_ERROR };
    }
    if (res.ok) {
      const data = { item: res.item, listings: res.listings, meta: res.meta };
      dispatch({ type: "consign/success", data });
    } else {
      const cached = res.cached;
      dispatch({
        type: "consign/failure",
        catalogId: item.catalogId,
        error: res.error,
        cached: cached === void 0 ? void 0 : { item: cached.item, listings: cached.listings, meta: cached.meta }
      });
    }
  };
  const loadBlueprints = async (query, page, refresh) => {
    dispatch({ type: "blueprints/start", query, page });
    let res;
    try {
      res = await getApi().blueprints({
        query,
        page,
        ...refresh ? { refresh: true } : {}
      });
    } catch {
      res = { ok: false, error: NETWORK_ERROR };
    }
    if (res.ok) {
      const data = {
        items: res.items,
        page: res.page,
        totalPages: res.totalPages,
        total: res.total,
        meta: res.meta
      };
      dispatch({ type: "blueprints/success", query, page, data });
    } else {
      const cached = res.cached;
      dispatch({
        type: "blueprints/failure",
        query,
        page,
        error: res.error,
        cached: cached === void 0 ? void 0 : {
          items: cached.items,
          page: cached.page,
          totalPages: cached.totalPages,
          total: cached.total,
          meta: cached.meta
        }
      });
    }
  };
  const loadBlueprintDetail = async (id, refresh) => {
    dispatch({ type: "blueprint/start", id });
    let res;
    try {
      res = await getApi().blueprint(id, refresh ? { refresh: true } : void 0);
    } catch {
      res = { ok: false, error: NETWORK_ERROR };
    }
    if (res.ok) {
      dispatch({ type: "blueprint/success", id, data: res.blueprint, meta: res.meta });
    } else {
      const cached = res.cached;
      dispatch({
        type: "blueprint/failure",
        id,
        error: res.error,
        cached: cached === void 0 ? void 0 : { data: cached.blueprint, meta: cached.meta }
      });
    }
  };
  const loadPlanet = async (rawCode, refresh, logSearch = false) => {
    const code = rawCode.trim().toUpperCase();
    dispatch({ type: "planet/start", code });
    let res;
    try {
      res = await getApi().planet(code, refresh ? { refresh: true } : void 0);
    } catch {
      res = { ok: false, error: NETWORK_ERROR };
    }
    if (res.ok) {
      dispatch({ type: "planet/success", code, data: res.planet, meta: res.meta });
      const found = res.planet.found !== false;
      if (!found) logOnlinePlanetNotFound();
      if (logSearch) {
        logOnlineSearch({ mode: "code", formatHint: false }, found ? 1 : 0);
        logOnlineSearchSubmit("market", "code", true, found);
        if (!found) logOnlineSearchCodeFallback("market");
      }
    } else {
      const cached = res.cached;
      dispatch({
        type: "planet/failure",
        code,
        error: res.error,
        cached: cached === void 0 ? void 0 : { data: cached.planet, meta: cached.meta }
      });
      if (logSearch) {
        logOnlineSearch({ mode: "code", formatHint: false }, 0);
        logOnlineSearchSubmit("market", "code", true, false);
      }
    }
  };
  const runItemSearch = async (section, query) => {
    let res;
    try {
      res = await getApi().items({ query });
    } catch {
      res = { ok: false, error: NETWORK_ERROR };
    }
    if (res.ok) {
      dispatch({ type: "search/success", section, query, results: res.items });
      logOnlineSearch({ mode: "item", formatHint: false }, res.items.length);
    } else {
      dispatch({ type: "search/failure", section, query, error: res.error });
      logOnlineSearch({ mode: "item", formatHint: false }, 0);
    }
  };
  const submitSearch = (section, raw, options = {}) => {
    const clearLocalInput = () => {
      if (section === "market") setMarketInput("");
      else setShopsInput("");
    };
    const trimmed = String(raw ?? "").trim();
    const parsed = options.forceItem ? {
      mode: trimmed === "" ? "empty" : "item",
      query: trimmed,
      formatHint: false
    } : parseOnlineSearch(raw);
    dispatch({
      type: "search/submit",
      raw,
      section,
      forceItem: options.forceItem === void 0 ? void 0 : options.forceItem
    });
    if (parsed.mode === "empty") {
      clearLocalInput();
      logOnlineSearchSubmit(section, "empty", false);
      logOnlineSearchClear(section, "empty");
      logOnlineSearch({ mode: "empty", formatHint: false }, 0);
      return;
    }
    if (parsed.mode === "code") {
      const code = parsed.code ?? "";
      if (code === "") return;
      void loadPlanet(code, false, true);
      return;
    }
    const query = parsed.query ?? "";
    if (query === "") {
      clearLocalInput();
      logOnlineSearchSubmit(section, "empty", false);
      logOnlineSearchClear(section, "empty");
      logOnlineSearch({ mode: "item", formatHint: false }, 0);
      return;
    }
    logOnlineSearchSubmit(section, "item", true);
    void runItemSearch(section, query);
  };
  const runWishlistCheck = async (refresh) => {
    const store = getWishlistStore();
    let items = [];
    try {
      items = store.list();
    } catch {
      items = [];
    }
    logOnlineWishlistStart(items.length);
    const startedAt = new Date(clock()).toISOString();
    dispatch({
      type: "wishlist/check-start",
      catalogIds: items.map((item) => item.catalogId),
      at: startedAt
    });
    let ok = 0;
    let empty = 0;
    let failed = 0;
    await Promise.all(
      items.map(async (wish) => {
        const opts = refresh ? { refresh: true } : void 0;
        let shopsRes;
        let consignRes;
        try {
          shopsRes = await getApi().shops(wish.catalogId, opts);
        } catch {
          shopsRes = { ok: false, error: NETWORK_ERROR };
        }
        try {
          consignRes = await getApi().consign(wish.catalogId, opts);
        } catch {
          consignRes = { ok: false, error: NETWORK_ERROR };
        }
        const shopsOk = shopsRes.ok;
        const consignOk = consignRes.ok;
        const shopsCount = shopsOk ? shopsRes.stores.length : 0;
        const consignCount = consignOk ? consignRes.listings.length : 0;
        const shops = shopsOk ? shopsRes.stores.map((store2) => ({
          code: store2.code,
          updatedAt: store2.updatedAt ?? null,
          source: store2.source ?? null
        })) : [];
        const consign = consignOk ? consignRes.listings.map((listing) => ({
          code: listing.code,
          price: listing.price ?? null,
          updatedAt: listing.updatedAt ?? null,
          source: listing.source ?? null
        })) : [];
        let status;
        let error = null;
        if (!shopsOk || !consignOk) {
          status = "error";
          failed += 1;
          error = !shopsOk ? shopsRes.error : consignRes.error;
        } else if (shopsCount === 0 && consignCount === 0) {
          status = "empty";
          empty += 1;
        } else {
          status = "ok";
          ok += 1;
        }
        dispatch({
          type: "wishlist/check-item",
          catalogId: wish.catalogId,
          status,
          shopsCount,
          consignCount,
          error,
          checkedAt: new Date(clock()).toISOString(),
          shops,
          consign
        });
      })
    );
    const summary = { ok, empty, failed };
    dispatch({ type: "wishlist/check-done", summary });
    logOnlineWishlistDone(summary);
  };
  (0, import_react12.useEffect)(() => {
    if (props.section === void 0) {
      lastControlledSection.current = void 0;
      lastRequestedSection.current = null;
      return;
    }
    const previous = lastControlledSection.current;
    lastControlledSection.current = props.section;
    if (previous !== props.section) {
      const requested = lastRequestedSection.current;
      lastRequestedSection.current = null;
      if (previous !== void 0 && requested !== props.section) {
        logOnlineSectionChange(previous, props.section, "controlled");
      }
    }
    if (state2.section !== props.section) {
      dispatch({ type: "section/change", section: props.section });
    }
  }, [props.section, state2.section]);
  (0, import_react12.useEffect)(() => {
    if (detailChangeCodeLogPending.current && effectiveSection !== "market") {
      detailChangeCodeLogPending.current = false;
      shouldFocusMarketSearch.current = false;
      logOnlineDetailChangeCode(false);
      return;
    }
    if (effectiveSection !== "market") return;
    if (!shouldFocusMarketSearch.current) return;
    const input = marketSearchInputRef.current;
    if (input === null) {
      if (detailChangeCodeLogPending.current) {
        detailChangeCodeLogPending.current = false;
        shouldFocusMarketSearch.current = false;
        logOnlineDetailChangeCode(false);
      }
      return;
    }
    shouldFocusMarketSearch.current = false;
    input.focus();
    if (detailChangeCodeLogPending.current) {
      detailChangeCodeLogPending.current = false;
      logOnlineDetailChangeCode(input.ownerDocument?.activeElement === input);
    }
  }, [effectiveSection, state2.planet.open, state2.section]);
  (0, import_react12.useEffect)(() => {
    if (!active) return;
    const scopedState = state2.section === effectiveSection ? state2 : { ...state2, section: effectiveSection };
    const pending = onlinePendingLoads(active, scopedState);
    const targetNames = [];
    if (pending.overview) targetNames.push("overview");
    if (pending.market !== null) targetNames.push("market");
    if (pending.shops !== null) targetNames.push("shops");
    if (pending.consign !== null) targetNames.push("consign");
    if (pending.blueprints !== null) targetNames.push("blueprints");
    if (pending.blueprint !== null) targetNames.push("blueprint");
    if (pending.planet !== null) targetNames.push("planet");
    if (targetNames.length > 0) logOnlineLoadPending(effectiveSection, targetNames.join(","));
    if (pending.overview) void loadOverview(false);
    if (pending.market !== null) void loadMarket(pending.market, false);
    if (pending.shops !== null) void loadShops(pending.shops, false);
    if (pending.consign !== null) void loadConsign(pending.consign, false);
    if (pending.blueprints !== null) {
      void loadBlueprints(pending.blueprints.query, pending.blueprints.page, false);
    }
    if (pending.blueprint !== null) void loadBlueprintDetail(pending.blueprint, false);
    if (pending.planet !== null) void loadPlanet(pending.planet, false);
  }, [active, state2, effectiveSection]);
  (0, import_react12.useEffect)(() => {
    if (!active) return;
    if (effectiveSection !== "shops" || state2.selectedItem !== null) return;
    if (shopList.status === "loading" || shopList.status === "error") return;
    if (shopList.status !== "idle") {
      if (shopList.loadedAt === null) return;
      if (clock() - shopList.loadedAt < 45e3) return;
    }
    void loadShopList(1, false, false);
  }, [active, effectiveSection, state2.selectedItem]);
  (0, import_react12.useEffect)(() => {
    if (!active) return;
    let items = [];
    try {
      items = getWishlistStore().list();
    } catch {
      items = [];
    }
    dispatch({ type: "wishlist/sync", items });
  }, [active]);
  (0, import_react12.useEffect)(() => {
    if (!active) {
      wishlistCheckKey.current = null;
      return;
    }
    if (effectiveSection !== "wishlist") {
      wishlistCheckKey.current = null;
      return;
    }
    if (wishlistCheckKey.current === "wishlist") return;
    wishlistCheckKey.current = "wishlist";
    void runWishlistCheck(false);
  }, [active, effectiveSection]);
  const requestSection = (section, source = "nav", forceNotify = false) => {
    const changed = section !== effectiveSection;
    if (!changed && !forceNotify) return;
    if (changed) logOnlineSectionChange(effectiveSection, section, source);
    dispatch({ type: "section/change", section });
    lastRequestedSection.current = section;
    onSectionChange?.(section);
  };
  const handleSectionChange = (section) => {
    requestSection(section, "nav");
  };
  const handleCropChange = (crop) => {
    dispatch({ type: "market/crop", crop });
  };
  const handleRefresh = () => {
    const scopedState = state2.section === effectiveSection ? state2 : { ...state2, section: effectiveSection };
    for (const target of onlineRefreshTargets(scopedState)) {
      switch (target.kind) {
        case "overview":
          void loadOverview(true);
          break;
        case "market":
          void loadMarket(target.crop, true);
          break;
        case "shops":
          void loadShops(target.item, true);
          break;
        case "consign":
          void loadConsign(target.item, true);
          break;
        case "blueprints":
          void loadBlueprints(target.query, target.page, true);
          break;
        case "wishlist":
          void runWishlistCheck(true);
          break;
        case "planet":
          void loadPlanet(target.code, true);
          break;
        case "blueprint":
          void loadBlueprintDetail(target.id, true);
          break;
      }
    }
    if (effectiveSection === "shops" && state2.selectedItem === null) {
      void loadShopList(1, true, false);
    }
  };
  const handleRetryOverview = () => {
    void loadOverview(true);
  };
  const handleRetryMarket = (crop) => {
    void loadMarket(crop, true);
  };
  const handleRetryShops = () => {
    if (state2.selectedItem !== null && state2.selectedItem.available) {
      void loadShops(state2.selectedItem, true);
    }
  };
  const handleShopListMore = () => {
    if (shopList.status === "loading" || !shopList.hasMore) return;
    void loadShopList(shopList.page + 1, false, true);
  };
  const handleRetryShopList = () => {
    void loadShopList(1, true, false);
  };
  const handleRetryConsign = () => {
    if (state2.selectedItem !== null && state2.selectedItem.available) {
      void loadConsign(state2.selectedItem, true);
    }
  };
  const handleRetryBlueprints = () => {
    void loadBlueprints(state2.blueprints.query, state2.blueprints.page, true);
  };
  const handleRetryBlueprintDetail = () => {
    const id = state2.blueprintDetail.id;
    if (id !== null) void loadBlueprintDetail(id, true);
  };
  const handleRetryPlanet = () => {
    if (state2.planet.code !== "") void loadPlanet(state2.planet.code, true);
  };
  const isSearchActive = (search) => search.mode !== null || search.query !== "" || search.status !== "idle" || search.results.length > 0 || search.error !== null;
  const clearSectionSearch = (section, source) => {
    if (section === "market") {
      setMarketInput("");
      dispatch({ type: "search/clear", section: "market" });
    } else if (section === "shops") {
      setShopsInput("");
      dispatch({ type: "search/clear", section: "shops" });
    } else {
      setBlueprintInput("");
      dispatch({ type: "blueprints/clear" });
    }
    logOnlineSearchClear(section, source);
  };
  const handleChangePlanetCode = () => {
    dispatch({ type: "planet/close" });
    dispatch({ type: "blueprint/close" });
    requestSection("market", "planet_code", true);
    shouldFocusMarketSearch.current = true;
    const input = effectiveSection === "market" ? marketSearchInputRef.current : null;
    if (input !== null) {
      shouldFocusMarketSearch.current = false;
      input.focus();
      logOnlineDetailChangeCode(input.ownerDocument?.activeElement === input);
      return;
    }
    detailChangeCodeLogPending.current = true;
  };
  const handleSelectItem = (item) => {
    logOnlineItemOpen(item.available, item.isCrop);
    if (!item.available) return;
    if (effectiveSection === "market" || effectiveSection === "shops") {
      const search = effectiveSection === "market" ? state2.marketSearch : state2.shopsSearch;
      if (isSearchActive(search)) {
        logOnlineSearchClear(effectiveSection, "item/select");
        if (effectiveSection === "market") setMarketInput("");
        else setShopsInput("");
      }
    }
    applyItemSelectTransition(effectiveSection, item, requestSection, dispatch);
  };
  const handleClearItem = () => {
    if (effectiveSection === "market" || effectiveSection === "shops") {
      const search = effectiveSection === "market" ? state2.marketSearch : state2.shopsSearch;
      if (isSearchActive(search)) {
        logOnlineSearchClear(effectiveSection, "item/clear");
        if (effectiveSection === "market") setMarketInput("");
        else setShopsInput("");
      }
    }
    dispatch({ type: "item/clear" });
  };
  const handleFilterCrop = (item) => {
    clearSectionSearch("market", "item/select");
    dispatch({ type: "market/crop", crop: item.title });
  };
  const handleViewInShops = (item) => {
    clearSectionSearch("market", "item/select");
    requestSection("shops", "nav");
    setShopsInput(item.title);
    submitSearch("shops", item.title, { forceItem: true });
  };
  const handleFallbackToItems = (code) => {
    setMarketInput(code);
    submitSearch("market", code, { forceItem: true });
  };
  const handleSelectRef = (entry) => {
    const available = entry.catalogId !== null;
    const catalogId = entry.catalogId;
    const title = entry.title !== null && entry.title !== "" ? entry.title : catalogId !== null ? catalogId : entry.onlineItemId !== null ? String(entry.onlineItemId) : "\u672A\u77E5\u7269\u54C1";
    handleSelectItem({
      catalogId: catalogId ?? "",
      title,
      category: entry.category ?? "",
      subcategory: entry.subcategory ?? "",
      isCrop: (state2.overview.data?.crops ?? []).includes(title),
      onlineItemId: entry.onlineItemId,
      available
    });
  };
  const handleClosePlanet = () => {
    dispatch({ type: "planet/close" });
  };
  const handleOpenBlueprint = (id) => {
    dispatch({ type: "blueprint/open", id });
    void loadBlueprintDetail(id, false);
  };
  const handleCloseBlueprint = () => {
    dispatch({ type: "blueprint/close" });
  };
  const handleBlueprintsSearch = (event) => {
    event.preventDefault();
    const query = blueprintInput.trim();
    if (query === "") {
      setBlueprintInput("");
      if (state2.blueprintDetail.open || state2.blueprints.query !== "") {
        logOnlineSearchClear("blueprints", "empty");
      }
      dispatch({ type: "blueprint/close" });
    }
    void loadBlueprints(query, 1, false);
  };
  const handleBlueprintsPage = (page) => {
    if (page < 1) return;
    if (state2.blueprints.load.data !== null && page > state2.blueprints.load.data.totalPages) return;
    void loadBlueprints(state2.blueprints.query, page, false);
  };
  const handleMarketInputChange = (value) => {
    setMarketInput(value);
    if (value === "" && isSearchActive(state2.marketSearch)) {
      clearSectionSearch("market", "empty");
    }
  };
  const handleShopsInputChange = (value) => {
    setShopsInput(value);
    if (value === "" && isSearchActive(state2.shopsSearch)) {
      clearSectionSearch("shops", "empty");
    }
  };
  const handleBlueprintInputChange = (value) => {
    setBlueprintInput(value);
    if (value === "" && (state2.blueprintDetail.open || state2.blueprints.query !== "")) {
      clearSectionSearch("blueprints", "empty");
    }
  };
  const handleMarketSearch = (event) => {
    event.preventDefault();
    submitSearch("market", marketInput);
  };
  const handleShopsSearch = (event) => {
    event.preventDefault();
    submitSearch("shops", shopsInput, { forceItem: true });
  };
  const handleClearMarketSearch = () => {
    clearSectionSearch("market", "ex");
  };
  const handleClearShopsSearch = () => {
    clearSectionSearch("shops", "ex");
  };
  const handleClearBlueprintsSearch = () => {
    clearSectionSearch("blueprints", "ex");
  };
  const handleAddWish = (item) => {
    if (!item.available) return;
    const added = getWishlistStore().add({ catalogId: item.catalogId, title: item.title });
    if (added !== null) dispatch({ type: "wishlist/add", item: added });
  };
  const handleRemoveWish = (catalogId) => {
    getWishlistStore().remove(catalogId);
    dispatch({ type: "wishlist/remove", catalogId });
  };
  const handleCopyCode = async (code) => {
    let ok = false;
    try {
      const clipboard = typeof navigator !== "undefined" && navigator !== null ? navigator.clipboard : void 0;
      if (clipboard !== void 0 && typeof clipboard.writeText === "function") {
        await clipboard.writeText(code);
        ok = true;
      } else if (typeof document !== "undefined") {
        const input = document.createElement("textarea");
        input.value = code;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        ok = document.execCommand("copy");
        document.body.removeChild(input);
      }
    } catch {
      ok = false;
    }
    dispatch({ type: "copy/result", ok });
    logOnlineCopy(ok);
  };
  const handleThumbError = (blueprintId) => {
    if (state2.thumbnailFailed[blueprintId] === true) return;
    dispatch({ type: "blueprint/thumbnail-fail", blueprintId });
    logOnlineThumbnailFallback(blueprintId);
  };
  const isWishlisted = (catalogId) => state2.wishlist.some((item) => item.catalogId === catalogId);
  const renderWishlistToggle = (item) => isWishlisted(item.catalogId) ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-tabs-note", children: "\u5DF2\u5728\u5FC3\u613F\u5355" }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
    "button",
    {
      type: "button",
      className: "pp-online-btn small",
      "data-online-wish-add": item.catalogId,
      "aria-label": `\u5C06${item.title}\u52A0\u5165\u5FC3\u613F\u5355`,
      onClick: () => handleAddWish(item),
      children: "\u52A0\u5165\u5FC3\u613F\u5355"
    }
  );
  const renderLoading = (label) => /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-loading", "data-online-loading": "true", children: label });
  const renderError = (error, onRetry) => {
    const kind = error.kind;
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-error", "data-online-error": kind, children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { children: errorHeading(kind) }),
      kind !== "not-mapped" && error.message !== errorHeading(kind) ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { children: error.message }) : null,
      kind !== "not-mapped" && onRetry !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
        "button",
        {
          type: "button",
          className: "pp-online-btn small",
          "data-online-retry": "true",
          onClick: onRetry,
          children: "\u91CD\u8BD5"
        }
      ) : null
    ] });
  };
  const renderStale = (load, onRetry) => {
    if (load.status !== "stale") return null;
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-stale", "data-online-stale": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { children: [
        "\u6570\u636E\u53EF\u80FD\u5DF2\u8FC7\u671F\uFF0C\u6700\u540E\u6210\u529F\u65F6\u95F4\uFF1A",
        formatOnlineTime(load.meta?.fetchedAt) || "\u2014"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
        "button",
        {
          type: "button",
          className: "pp-online-btn small",
          "data-online-retry": "true",
          onClick: onRetry,
          children: "\u91CD\u8BD5"
        }
      )
    ] });
  };
  const renderThumb = (blueprint) => {
    if (state2.thumbnailFailed[blueprint.id] === true || blueprint.thumbnailUrl === null) {
      return thumbFallback(blueprint.id);
    }
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
      "img",
      {
        className: "pp-online-thumb",
        src: blueprint.thumbnailUrl,
        alt: blueprint.title,
        onError: () => handleThumbError(blueprint.id)
      }
    );
  };
  const renderMarket = () => {
    const crops = state2.overview.data?.crops ?? [];
    const list = crops.includes(state2.marketCrop) || state2.marketCrop === "" ? crops : [...crops, state2.marketCrop];
    const load = state2.marketCrop === "" ? void 0 : state2.market[state2.marketCrop];
    const data = load?.data ?? null;
    const overviewData2 = state2.overview.data;
    const detailMap = new Map((overviewData2?.cropDetails ?? []).map((detail) => [detail.name, detail]));
    const activeDetail = state2.marketCrop === "" ? void 0 : detailMap.get(state2.marketCrop);
    let fallback;
    if (load !== void 0) {
      fallback = null;
    } else if (state2.overview.status === "idle" || state2.overview.status === "loading") {
      fallback = renderLoading("\u6B63\u5728\u52A0\u8F7D\u83DC\u5E02\u62A5\u4EF7\u2026");
    } else if (state2.overview.status === "error" && overviewData2 === null) {
      fallback = renderError(state2.overview.error ?? NETWORK_ERROR, handleRetryOverview);
    } else if (overviewData2 === null || overviewData2.crops.length === 0) {
      fallback = /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-empty", "data-online-empty": "true", children: "\u6682\u65E0\u62A5\u4EF7" });
    } else {
      fallback = renderLoading("\u6B63\u5728\u51C6\u5907\u83DC\u5E02\u62A5\u4EF7\u2026");
    }
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("section", { className: "pp-online-panel pp-online-market", "data-online-panel": "market", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-overview", "data-online-overview": "true", children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-overview-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-title", children: "\u5E02\u96C6\u6982\u51B5" }),
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
            "button",
            {
              type: "button",
              className: "pp-online-btn small pp-online-refresh",
              "data-online-refresh": "true",
              onClick: handleRefresh,
              children: "\u5237\u65B0"
            }
          )
        ] }),
        renderOverviewBody()
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
        "form",
        {
          className: "pp-online-search",
          "data-online-market-search": "true",
          onSubmit: handleMarketSearch,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "input",
              {
                ref: marketSearchInputRef,
                className: "pp-online-input",
                "aria-label": "\u641C\u7D22\u661F\u7A7A\u7801\u6216\u7269\u54C1",
                placeholder: "\u8F93\u5165 8 \u4F4D\u661F\u7A7A\u7801\u6216\u7269\u54C1\u540D\u79F0",
                value: marketInput,
                onChange: (event) => handleMarketInputChange(event.target.value)
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "submit", className: "pp-online-btn", children: "\u641C\u7D22" }),
            marketInput !== "" || isSearchActive(state2.marketSearch) || state2.planet.open ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "button",
              {
                type: "button",
                className: "pp-online-btn small",
                "data-online-search-clear": "market",
                "aria-label": "\u6E05\u7A7A\u83DC\u5E02\u641C\u7D22",
                onClick: handleClearMarketSearch,
                children: "\xD7"
              }
            ) : null
          ]
        }
      ),
      state2.planet.open ? renderPlanetDetail() : /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
        renderSearchResults("market"),
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-head-row", children: /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("h3", { children: "\u661F\u6D77\u83DC\u5E02" }),
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-subtitle", children: "\u4ECA\u65E5\u661F\u7403\u6536\u8D2D\u62A5\u4EF7 \xB7 06:00 \u6362\u65E5" })
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-crop-grid", children: list.map((crop) => {
          const detail = detailMap.get(crop);
          const active2 = crop === state2.marketCrop;
          return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
            "button",
            {
              type: "button",
              className: "pp-online-crop",
              "data-online-crop": crop,
              "data-active": active2 ? "true" : "false",
              onClick: () => handleCropChange(crop),
              children: [
                renderIcon(crop, detail?.icon, "lg"),
                /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-crop-name", children: crop }),
                /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-crop-price", children: detail ? `${priceText2(detail.price)} \u788E\u94B1` : "\u53C2\u8003\u4EF7 \u2014" }),
                /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-crop-meta", children: detail ? `${detail.planetCount ?? "\u2014"} \u4E2A\u661F\u7403 \xB7 ${detail.quoteCount ?? "\u2014"} \u6761\u62A5\u4EF7` : "\u7B49\u5F85\u62A5\u4EF7" })
              ]
            },
            crop
          );
        }) }),
        activeDetail !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-market-summary", "data-online-market-summary": "true", children: [
          renderIcon(activeDetail.name, activeDetail.icon, "md"),
          /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: activeDetail.name }),
            " \u4ECA\u65E5\u53C2\u8003\u4EF7",
            " ",
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("b", { className: "pp-online-crop-price", children: priceText2(activeDetail.price) }),
            " \u788E\u94B1\uFF0C",
            activeDetail.planetCount ?? "\u2014",
            " \u4E2A\u661F\u7403\u5728\u6536\u8D2D"
          ] })
        ] }) : null,
        load === void 0 ? fallback : /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
          renderStale(load, () => handleRetryMarket(state2.marketCrop)),
          load.status === "error" && data === null ? renderError(
            load.error ?? NETWORK_ERROR,
            () => handleRetryMarket(state2.marketCrop)
          ) : null,
          load.status === "loading" && data === null ? renderLoading("\u6B63\u5728\u52A0\u8F7D\u83DC\u5E02\u62A5\u4EF7\u2026") : null,
          load.status === "idle" ? renderLoading("\u6B63\u5728\u51C6\u5907\u83DC\u5E02\u62A5\u4EF7\u2026") : null,
          data !== null ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
            data.quotes.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-empty", "data-online-empty": "true", children: "\u6682\u65E0\u62A5\u4EF7" }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("ul", { className: "pp-online-quotes", children: data.quotes.map((quote, index) => /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
              "li",
              {
                className: "pp-online-quote",
                "data-online-quote": quote.code,
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-quote-main", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                      "button",
                      {
                        type: "button",
                        className: "pp-online-code",
                        "data-online-quote-code": quote.code,
                        title: "\u70B9\u51FB\u590D\u5236\u661F\u7A7A\u7801",
                        onClick: () => void handleCopyCode(quote.code),
                        children: quote.code
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { className: "pp-online-price", "data-online-price": "true", children: [
                      priceText2(quote.price),
                      quote.price !== null && quote.price !== void 0 && quote.price !== "" ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("small", { children: " \u788E\u94B1" }) : null
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-quote-meta", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { children: formatOnlineTime(quote.updatedAt) || "\u2014" }),
                    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { children: quote.source ?? "\u2014" })
                  ] })
                ]
              },
              `${quote.code}-${index}`
            )) }),
            data.tops.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-tops", "data-online-tops": "true", children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-muted", children: "\u661F\u5E03\u7EC8\u7AEF\u70ED\u95E8\u661F\u7A7A\u7801\uFF1A" }),
              data.tops.slice(0, 5).map((code) => /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                "button",
                {
                  type: "button",
                  className: "pp-online-chip",
                  "data-online-top": code,
                  title: "\u70B9\u51FB\u590D\u5236\u661F\u7A7A\u7801",
                  onClick: () => void handleCopyCode(code),
                  children: code
                },
                code
              ))
            ] }) : null
          ] }) : null
        ] })
      ] })
    ] });
  };
  const renderShops = () => {
    const item = state2.selectedItem;
    const load = state2.shops;
    const data = load.data;
    const overviewData2 = state2.overview.data;
    const hotItems = overviewData2?.hotItems ?? [];
    const renderStoreCards = (stores) => /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("ul", { className: "pp-online-stores", children: stores.map((store, index) => {
      const shelves = store.shelves ?? [];
      const seeds = store.seeds ?? [];
      return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
        "li",
        {
          className: "pp-online-store",
          "data-online-store": store.code,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-store-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                "button",
                {
                  type: "button",
                  className: "pp-online-code",
                  "data-online-store-code": store.code,
                  title: "\u70B9\u51FB\u590D\u5236\u661F\u7A7A\u7801",
                  onClick: () => void handleCopyCode(store.code),
                  children: store.code
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { className: "pp-online-pill", children: [
                "\u661F\u7CFB ",
                store.galaxy ?? "\u2014"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-muted", children: formatOnlineTime(store.updatedAt) || "\u2014" }),
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-muted", children: store.source ?? "\u2014" })
            ] }),
            shelves.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-store-block", children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-store-label", children: "\u8D27\u67B6" }),
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("ul", { className: "pp-online-shelves", children: shelves.map((shelf, shelfIndex) => {
                const label = storeRefLabel(shelf);
                const purchasePrice = shelfPriceText(shelf.purchasePrice);
                return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("li", { className: "pp-online-shelf", children: [
                  renderIcon(label, shelf.icon, "lg"),
                  /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-shelf-name", children: label }),
                  purchasePrice ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                    "span",
                    {
                      className: "pp-online-shelf-price",
                      "data-online-shelf-price": "purchase",
                      children: purchasePrice
                    }
                  ) : null
                ] }, shelfIndex);
              }) })
            ] }) : null,
            seeds.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-store-block", children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-store-label", children: "\u79CD\u5B50" }),
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("ul", { className: "pp-online-shelves", children: seeds.map((seed, seedIndex) => {
                const label = storeRefLabel(seed);
                return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("li", { className: "pp-online-seed", children: [
                  renderIcon(label, seed.icon, "lg"),
                  /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-shelf-name", children: label })
                ] }, seedIndex);
              }) })
            ] }) : null
          ]
        },
        `${store.code}-${index}`
      );
    }) });
    const renderHotItems = () => {
      if (hotItems.length === 0) return null;
      return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-hot-section", "data-online-hot-items": "true", children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-section-label", children: "\u70ED\u95E8\u7269\u54C1" }),
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-hot-items", children: hotItems.map((hot, index) => {
          const label = storeRefLabel(hot);
          const available = hot.catalogId !== null;
          return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
            "button",
            {
              type: "button",
              className: "pp-online-hot-item",
              "data-online-hot-item": hot.catalogId ?? String(hot.onlineItemId ?? ""),
              disabled: !available,
              onClick: () => handleSelectRef(hot),
              children: [
                renderIcon(label, hot.icon, "sm"),
                /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { children: label }),
                /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("small", { children: [
                  hot.count,
                  " \u5BB6"
                ] })
              ]
            },
            `${hot.catalogId ?? hot.onlineItemId ?? index}-${index}`
          );
        }) })
      ] });
    };
    const renderShopDirectory = () => {
      const stores = shopList.stores;
      return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
        shopList.status === "stale" && shopList.error !== null ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-stale", "data-online-stale": "true", role: "status", children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { children: [
            "\u683C\u8FDE\u5546\u5E97\u5217\u8868\u53EF\u80FD\u5DF2\u8FC7\u671F",
            formatOnlineTime(shopList.meta?.fetchedAt) ? `\uFF08\u6700\u540E\u6210\u529F\u65F6\u95F4\uFF1A${formatOnlineTime(shopList.meta?.fetchedAt)}\uFF09` : ""
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "button", className: "pp-online-btn small", onClick: handleRetryShopList, children: "\u91CD\u8BD5" })
        ] }) : null,
        shopList.status === "error" && shopList.error !== null ? renderError(shopList.error, handleRetryShopList) : null,
        shopList.status === "idle" || shopList.status === "loading" && stores.length === 0 ? renderLoading("\u6B63\u5728\u52A0\u8F7D\u683C\u8FDE\u5546\u5E97\u5217\u8868\u2026") : null,
        stores.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-directory-summary", "data-online-shop-list-summary": "true", children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { children: [
              "\u5DF2\u5C55\u793A ",
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: stores.length }),
              " \u5BB6\u661F\u7403\u5546\u5E97"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { className: "pp-online-muted", children: [
              "\u7B2C ",
              shopList.page,
              " \u9875",
              shopList.hasMore ? " \xB7 \u8FD8\u6709\u66F4\u591A" : " \xB7 \u5DF2\u5230\u672B\u5C3E"
            ] })
          ] }),
          renderStoreCards(stores),
          shopList.hasMore ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-more-row", children: /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
            "button",
            {
              type: "button",
              className: "pp-online-btn pp-online-more",
              "data-online-shop-more": "true",
              disabled: shopList.status === "loading",
              onClick: handleShopListMore,
              children: shopList.status === "loading" ? "\u52A0\u8F7D\u4E2D\u2026" : "\u52A0\u8F7D\u66F4\u591A\u5546\u5E97"
            }
          ) }) : null
        ] }) : shopList.status === "ready" ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-empty", "data-online-empty": "true", children: "\u6682\u65E0\u683C\u8FDE\u5546\u5E97\u8BB0\u5F55" }) : null
      ] });
    };
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("section", { className: "pp-online-panel pp-online-shops", "data-online-panel": "shops", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-head-row", children: /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("h3", { children: "\u683C\u8FDE\u5546\u5E97" }),
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-subtitle", children: "\u6D4F\u89C8\u661F\u7403\u7684\u516C\u5F00\u8D27\u67B6\u4E0E\u79CD\u5B50" })
      ] }) }),
      item !== null && item.available ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-row", "data-online-item-head": item.catalogId, children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-item-title", children: item.title }),
        renderWishlistToggle(item),
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
          "button",
          {
            type: "button",
            className: "pp-online-btn small",
            "data-online-shops-all": "true",
            onClick: handleClearItem,
            children: "\u5168\u90E8\u5546\u5E97"
          }
        )
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
        "form",
        {
          className: "pp-online-search",
          "data-online-shops-search": "true",
          onSubmit: handleShopsSearch,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "input",
              {
                ref: shopsSearchInputRef,
                className: "pp-online-input",
                "aria-label": "\u641C\u7D22\u7269\u54C1\u540D\u79F0\u6216\u7F16\u53F7",
                placeholder: "\u641C\u7D22\u7269\u54C1\u540D\u79F0\u6216\u7F16\u53F7",
                value: shopsInput,
                onChange: (event) => handleShopsInputChange(event.target.value)
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "submit", className: "pp-online-btn", children: "\u641C\u7D22\u7269\u54C1" }),
            shopsInput !== "" || isSearchActive(state2.shopsSearch) ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "button",
              {
                type: "button",
                className: "pp-online-btn small",
                "data-online-search-clear": "shops",
                "aria-label": "\u6E05\u7A7A\u683C\u8FDE\u5546\u5E97\u641C\u7D22",
                onClick: handleClearShopsSearch,
                children: "\xD7"
              }
            ) : null
          ]
        }
      ),
      renderSearchResults("shops"),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { style: { height: 10 } }),
      item === null ? isSearchActive(state2.shopsSearch) ? null : /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-shop-directory", "data-online-shop-directory": "true", children: [
        renderHotItems(),
        renderShopDirectory()
      ] }) : !item.available ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-empty", "data-online-unmapped": "true", children: "\u6682\u65E0\u5E02\u96C6\u6570\u636E" }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
        renderStale(load, handleRetryShops),
        load.status === "error" && data === null ? renderError(load.error ?? NETWORK_ERROR, handleRetryShops) : null,
        (load.status === "loading" || load.status === "idle") && data === null ? renderLoading("\u6B63\u5728\u52A0\u8F7D\u683C\u8FDE\u5546\u5E97\u2026") : null,
        data !== null ? data.stores.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-empty", "data-online-empty": "true", children: "\u6682\u65E0\u8D27\u67B6\u8BB0\u5F55" }) : renderStoreCards(data.stores) : null
      ] })
    ] });
  };
  const renderConsign = () => {
    const item = state2.selectedItem;
    const load = state2.consign;
    const data = load.data;
    const renderConsignDirectory = () => {
      const overviewLoad = state2.overview;
      const overviewData2 = overviewLoad.data;
      const allItems = overviewData2?.consignItems ?? [];
      if (overviewLoad.status === "idle" || overviewLoad.status === "loading" && overviewData2 === null) {
        return renderLoading("\u6B63\u5728\u52A0\u8F7D\u5BC4\u552E\u76EE\u5F55\u2026");
      }
      if (overviewLoad.status === "error" && overviewData2 === null) {
        return renderError(overviewLoad.error ?? NETWORK_ERROR, handleRetryOverview);
      }
      const query = consignQuery.trim().toLowerCase();
      const categories = Array.from(
        new Set(
          allItems.map((entry) => entry.subcategory || entry.category || "").filter((value) => value !== "")
        )
      );
      const filtered = allItems.filter((entry) => {
        if (consignCategory !== "all" && (entry.subcategory || entry.category || "") !== consignCategory) {
          return false;
        }
        if (query === "") return true;
        const haystack = [
          entry.title ?? "",
          entry.category ?? "",
          entry.subcategory ?? "",
          entry.onlineItemId ?? ""
        ].join(" ").toLowerCase();
        return haystack.includes(query);
      });
      const sorted = filtered.slice().sort((left, right) => {
        if (consignSort === "price") {
          const leftPrice = left.minPrice > 0 ? left.minPrice : Number.POSITIVE_INFINITY;
          const rightPrice = right.minPrice > 0 ? right.minPrice : Number.POSITIVE_INFINITY;
          if (leftPrice !== rightPrice) return leftPrice - rightPrice;
        }
        return right.count - left.count || (left.minPrice > 0 ? left.minPrice : Number.POSITIVE_INFINITY) - (right.minPrice > 0 ? right.minPrice : Number.POSITIVE_INFINITY);
      });
      const totalRecords = allItems.reduce((sum, entry) => sum + entry.count, 0);
      const knownPrices = allItems.map((entry) => entry.minPrice).filter((price) => price > 0);
      const minPrice = knownPrices.length === 0 ? null : Math.min(...knownPrices);
      return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-directory-summary", "data-online-consign-summary": "true", children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: allItems.length }),
            " \u79CD\u7269\u54C1\u5728\u5BC4\u552E"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { children: [
            "\u7D2F\u8BA1 ",
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: totalRecords }),
            " \u5BB6\u5728\u552E"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { children: [
            "\u6700\u4F4E ",
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: minPrice === null ? "\u2014" : minPrice }),
            " \u788E\u94B1\u8D77"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-directory-tools", children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
            "input",
            {
              className: "pp-online-input pp-online-directory-search",
              "aria-label": "\u7B5B\u9009\u5BC4\u552E\u7269\u54C1",
              placeholder: "\u7B5B\u9009\u7269\u54C1\u540D\u79F0\u6216\u5206\u7C7B",
              value: consignQuery,
              onChange: (event) => setConsignQuery(event.target.value)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-segment", role: "group", "aria-label": "\u5BC4\u552E\u6392\u5E8F", children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "button",
              {
                type: "button",
                className: "pp-online-chip",
                "data-online-consign-sort": "hot",
                "data-active": consignSort === "hot" ? "true" : "false",
                onClick: () => setConsignSort("hot"),
                children: "\u6309\u70ED\u5EA6"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "button",
              {
                type: "button",
                className: "pp-online-chip",
                "data-online-consign-sort": "price",
                "data-active": consignSort === "price" ? "true" : "false",
                onClick: () => setConsignSort("price"),
                children: "\u6309\u4F4E\u4EF7"
              }
            )
          ] })
        ] }),
        categories.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-chips", children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
            "button",
            {
              type: "button",
              className: "pp-online-chip",
              "data-online-consign-category": "all",
              "data-active": consignCategory === "all" ? "true" : "false",
              onClick: () => setConsignCategory("all"),
              children: "\u5168\u90E8"
            }
          ),
          categories.map((category) => /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
            "button",
            {
              type: "button",
              className: "pp-online-chip",
              "data-online-consign-category": category,
              "data-active": consignCategory === category ? "true" : "false",
              onClick: () => setConsignCategory(category),
              children: category
            },
            category
          ))
        ] }) : null,
        allItems.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-empty", "data-online-empty": "true", children: "\u6682\u65E0\u5BC4\u552E\u7269\u54C1" }) : sorted.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-empty", "data-online-empty": "true", children: "\u6CA1\u6709\u5339\u914D\u7684\u5BC4\u552E\u7269\u54C1" }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-consign-grid", children: sorted.map((entry, index) => {
          const label = storeRefLabel(entry);
          const available = entry.catalogId !== null;
          return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
            "button",
            {
              type: "button",
              className: "pp-online-consign-card",
              "data-online-consign-item": entry.catalogId ?? String(entry.onlineItemId ?? ""),
              disabled: !available,
              onClick: () => handleSelectRef(entry),
              children: [
                renderIcon(label, entry.icon, "lg"),
                /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-consign-name", children: label }),
                /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-consign-sub", children: entry.subcategory || entry.category || "\u7269\u54C1" }),
                /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-consign-price", children: entry.minPrice > 0 ? `${entry.minPrice} \u788E\u94B1\u8D77` : "\u4EF7\u683C\u672A\u77E5" }),
                /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { className: "pp-online-consign-count", children: [
                  entry.count,
                  " \u5BB6"
                ] }),
                !available ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-consign-unmapped", children: "\u6682\u65E0\u5E02\u96C6\u6570\u636E" }) : null
              ]
            },
            `${entry.catalogId ?? entry.onlineItemId ?? index}-${index}`
          );
        }) })
      ] });
    };
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("section", { className: "pp-online-panel pp-online-consign", "data-online-panel": "consign", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-head-row", children: /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("h3", { children: "\u5BC4\u552E" }),
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-subtitle", children: "\u770B\u770B\u661F\u7403\u4E0A\u6B63\u5728\u5BC4\u552E\u4EC0\u4E48" })
      ] }) }),
      item !== null && item.available ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-row", "data-online-item-head": item.catalogId, children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-item-title", children: item.title }),
        renderWishlistToggle(item),
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
          "button",
          {
            type: "button",
            className: "pp-online-btn small",
            "data-online-consign-back": "true",
            onClick: handleClearItem,
            children: "\u5BC4\u552E\u76EE\u5F55"
          }
        )
      ] }) : null,
      item === null ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-consign-directory", "data-online-consign-directory": "true", children: renderConsignDirectory() }) : !item.available ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-empty", "data-online-unmapped": "true", children: "\u6682\u65E0\u5E02\u96C6\u6570\u636E" }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
        renderStale(load, handleRetryConsign),
        load.status === "error" && data === null ? renderError(load.error ?? NETWORK_ERROR, handleRetryConsign) : null,
        (load.status === "loading" || load.status === "idle") && data === null ? renderLoading("\u6B63\u5728\u52A0\u8F7D\u5BC4\u552E\u884C\u60C5\u2026") : null,
        data !== null ? data.listings.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-empty", "data-online-empty": "true", children: "\u6682\u65E0\u5BC4\u552E\u8BB0\u5F55" }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("ul", { className: "pp-online-listings", children: data.listings.map((listing, index) => {
          const others = listing.entries.filter((entry) => {
            if (entry.onlineItemId !== null && item.onlineItemId !== null && entry.onlineItemId !== void 0 && item.onlineItemId !== void 0) {
              return entry.onlineItemId !== item.onlineItemId;
            }
            return entry.catalogId !== item.catalogId;
          });
          return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
            "li",
            {
              className: "pp-online-listing",
              "data-online-consign": listing.code,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-listing-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                    "button",
                    {
                      type: "button",
                      className: "pp-online-code",
                      "data-online-consign-code": listing.code,
                      title: "\u70B9\u51FB\u590D\u5236\u661F\u7A7A\u7801",
                      onClick: () => void handleCopyCode(listing.code),
                      children: listing.code
                    }
                  ),
                  /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-price", children: priceText2(listing.price) }),
                  /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-muted", children: formatOnlineTime(listing.updatedAt) || "\u2014" }),
                  /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-muted", children: listing.source ?? "\u2014" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-muted", children: [
                  "\u540C\u5E97\u5176\u5B83\u5BC4\u552E\uFF1A",
                  others.length === 0 ? "\u2014" : /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-others", children: others.map((entry, entryIndex) => /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-other", children: itemEntryLabel(entry) }, entryIndex)) })
                ] })
              ]
            },
            `${listing.code}-${index}`
          );
        }) }) : null
      ] })
    ] });
  };
  const renderBlueprints = () => {
    const { load, page, totalPages } = { ...state2.blueprints, totalPages: state2.blueprints.load.data?.totalPages ?? 0 };
    const data = load.data;
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("section", { className: "pp-online-panel", "data-online-panel": "blueprints", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-head-row", children: /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("h3", { children: "\u661F\u84DD\u56FE" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
        "form",
        {
          className: "pp-online-search",
          "data-online-blueprints-search": "true",
          onSubmit: handleBlueprintsSearch,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "input",
              {
                ref: blueprintSearchInputRef,
                className: "pp-online-input",
                "aria-label": "\u641C\u7D22\u84DD\u56FE\u5173\u952E\u8BCD",
                placeholder: "\u641C\u7D22\u84DD\u56FE\u5173\u952E\u8BCD",
                value: blueprintInput,
                onChange: (event) => handleBlueprintInputChange(event.target.value)
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "submit", className: "pp-online-btn", children: "\u641C\u7D22\u84DD\u56FE" }),
            blueprintInput !== "" || state2.blueprintDetail.open || state2.blueprints.query !== "" ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "button",
              {
                type: "button",
                className: "pp-online-btn small",
                "data-online-search-clear": "blueprints",
                "aria-label": "\u6E05\u7A7A\u84DD\u56FE\u641C\u7D22",
                onClick: handleClearBlueprintsSearch,
                children: "\xD7"
              }
            ) : null
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { style: { height: 10 } }),
      state2.blueprintDetail.open ? renderBlueprintDetail() : /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
        renderStale(load, handleRetryBlueprints),
        load.status === "error" && data === null ? renderError(load.error ?? NETWORK_ERROR, handleRetryBlueprints) : null,
        (load.status === "loading" || load.status === "idle") && data === null ? renderLoading("\u6B63\u5728\u52A0\u8F7D\u661F\u84DD\u56FE\u2026") : null,
        data !== null ? data.items.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-empty", "data-online-empty": "true", children: "\u6682\u65E0\u84DD\u56FE" }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("ul", { className: "pp-online-blueprints", children: data.items.map((blueprint) => /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
            "li",
            {
              className: "pp-online-blueprint",
              "data-online-blueprint": blueprint.id,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
                  "button",
                  {
                    type: "button",
                    className: "pp-online-blueprint-open",
                    "data-online-blueprint-open": blueprint.id,
                    onClick: () => handleOpenBlueprint(blueprint.id),
                    children: [
                      renderThumb(blueprint),
                      /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { className: "pp-online-blueprint-main", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-blueprint-title", children: blueprint.title }),
                        /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { className: "pp-online-blueprint-author", children: [
                          " ",
                          blueprint.author
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-tags", children: blueprint.tags.map((tag) => /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-tag", children: tag }, tag)) }),
                        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-summary", children: blueprint.summary })
                      ] })
                    ]
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-stats", children: [
                  "\u6D4F\u89C8 ",
                  blueprint.stats.views,
                  " \xB7 \u70B9\u8D5E ",
                  blueprint.stats.likes,
                  " \xB7 \u590D\u5236",
                  " ",
                  blueprint.stats.copies
                ] })
              ]
            },
            blueprint.id
          )) }),
          /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-pager", children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "button",
              {
                type: "button",
                className: "pp-online-btn small",
                "data-online-page-prev": "true",
                disabled: page <= 1,
                onClick: () => handleBlueprintsPage(page - 1),
                children: "\u4E0A\u4E00\u9875"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { "data-online-page-info": "true", children: [
              "\u7B2C ",
              page,
              " / ",
              totalPages,
              " \u9875"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "button",
              {
                type: "button",
                className: "pp-online-btn small",
                "data-online-page-next": "true",
                disabled: page >= totalPages,
                onClick: () => handleBlueprintsPage(page + 1),
                children: "\u4E0B\u4E00\u9875"
              }
            )
          ] })
        ] }) : null
      ] })
    ] });
  };
  const renderSearchResults = (section) => {
    const search = section === "market" ? state2.marketSearch : state2.shopsSearch;
    if (search.mode !== "item" || search.status === "idle") return null;
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
      "div",
      {
        className: "pp-online-search-results",
        "data-online-search-results": "true",
        "data-online-search-section": section,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-head-row", children: /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("h3", { children: "\u7269\u54C1\u641C\u7D22\u7ED3\u679C" }) }),
          search.status === "loading" ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-loading", "data-online-search-loading": "true", children: "\u6B63\u5728\u641C\u7D22\u7269\u54C1\u2026" }) : null,
          search.status === "error" && search.error !== null ? renderError(search.error, () => submitSearch(section, search.query, { forceItem: true })) : null,
          search.status === "ready" ? search.results.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-empty", "data-online-search-empty": "true", children: "\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684\u7269\u54C1" }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("ul", { className: "pp-online-results", children: search.results.map((item) => /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
            "li",
            {
              className: "pp-online-result",
              "data-online-item": item.catalogId,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-item-title", children: item.title }),
                " ",
                /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { className: "pp-online-muted", children: [
                  item.category,
                  item.subcategory !== "" ? ` \xB7 ${item.subcategory}` : ""
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-row", children: item.available ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
                  section === "market" && item.isCrop ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                    "button",
                    {
                      type: "button",
                      className: "pp-online-btn small",
                      "data-online-item-filter": item.catalogId,
                      onClick: () => handleFilterCrop(item),
                      children: "\u8BBE\u4E3A\u7B5B\u9009"
                    }
                  ) : section === "market" ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                    "button",
                    {
                      type: "button",
                      className: "pp-online-btn small",
                      "data-online-item-shops": item.catalogId,
                      onClick: () => handleViewInShops(item),
                      children: "\u5728\u683C\u8FDE\u5546\u5E97\u67E5\u770B"
                    }
                  ) : /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                    "button",
                    {
                      type: "button",
                      className: "pp-online-btn small",
                      "data-online-item-open": item.catalogId,
                      onClick: () => handleSelectItem(item),
                      children: "\u67E5\u770B\u5E02\u96C6\u6570\u636E"
                    }
                  ),
                  renderWishlistToggle(item)
                ] }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                  "span",
                  {
                    className: "pp-online-tabs-note",
                    "data-online-item-unavailable": item.catalogId,
                    children: "\u6682\u65E0\u5E02\u96C6\u6570\u636E"
                  }
                ) })
              ]
            },
            item.catalogId
          )) }) : null
        ]
      }
    );
  };
  const renderBlueprintDetail = () => {
    const { load } = state2.blueprintDetail;
    const blueprint = load.data;
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
      "section",
      {
        className: "pp-online-panel",
        "data-online-panel": effectiveSection,
        "data-online-blueprint-detail": "true",
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-detail-head", children: /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
            "button",
            {
              type: "button",
              className: "pp-online-btn small",
              "data-online-blueprint-close": "true",
              onClick: handleCloseBlueprint,
              children: "\u8FD4\u56DE\u84DD\u56FE\u5217\u8868"
            }
          ) }),
          renderStale(load, handleRetryBlueprintDetail),
          load.status === "error" && blueprint === null ? renderError(load.error ?? NETWORK_ERROR, handleRetryBlueprintDetail) : null,
          (load.status === "loading" || load.status === "idle") && blueprint === null ? renderLoading("\u6B63\u5728\u52A0\u8F7D\u84DD\u56FE\u8BE6\u60C5\u2026") : null,
          blueprint !== null ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-detail-head", children: [
              renderThumb(blueprint),
              /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-blueprint-title", children: blueprint.title }),
                /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-blueprint-author", children: [
                  "\u4F5C\u8005\uFF1A",
                  blueprint.author
                ] })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-tags", children: blueprint.tags.map((tag) => /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-tag", children: tag }, tag)) }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("p", { className: "pp-online-summary", "data-online-blueprint-description": "true", children: blueprint.description !== "" ? blueprint.description : blueprint.summary }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-stats", children: [
              "\u6D4F\u89C8 ",
              blueprint.stats.views,
              " \xB7 \u70B9\u8D5E ",
              blueprint.stats.likes,
              " \xB7 \u590D\u5236",
              " ",
              blueprint.stats.copies
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-planet-block", children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: "\u5173\u8054\u661F\u7A7A\u7801" }),
              blueprint.codes.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-codes", children: blueprint.codes.map((code) => /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                "button",
                {
                  type: "button",
                  className: "pp-online-chip",
                  "data-online-blueprint-code": code,
                  title: "\u70B9\u51FB\u590D\u5236\u661F\u7A7A\u7801",
                  onClick: () => void handleCopyCode(code),
                  children: code
                },
                code
              )) }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                "span",
                {
                  className: "pp-online-muted",
                  "data-online-blueprint-no-code": "true",
                  children: "\u672A\u516C\u5F00\u661F\u7A7A\u7801"
                }
              )
            ] })
          ] }) : null
        ]
      }
    );
  };
  const renderPlanetDetail = () => {
    const { load, code } = state2.planet;
    const planet = load.data;
    const found = planet !== null && planet.found !== false;
    const notFound = load.status === "empty" || planet !== null && planet.found === false;
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
      "section",
      {
        className: "pp-online-panel",
        "data-online-panel": effectiveSection,
        "data-online-planet-detail": "true",
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-detail-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "button",
              {
                type: "button",
                className: "pp-online-btn small",
                "data-online-planet-close": "true",
                onClick: handleClosePlanet,
                children: "\u8FD4\u56DE"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "button",
              {
                type: "button",
                className: "pp-online-code",
                "data-online-planet-code": "true",
                title: "\u70B9\u51FB\u590D\u5236\u661F\u7A7A\u7801",
                onClick: () => void handleCopyCode(code),
                children: code
              }
            ),
            found ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "button",
              {
                type: "button",
                className: "pp-online-btn small pp-online-copy",
                "data-online-copy": "true",
                onClick: () => void handleCopyCode(code),
                children: "\u590D\u5236\u661F\u7A7A\u7801"
              }
            ) : null
          ] }),
          state2.copyFeedback !== null ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
            "div",
            {
              className: "pp-online-copy-feedback",
              "data-online-copy-feedback": state2.copyFeedback.ok ? "ok" : "fail",
              children: state2.copyFeedback.message
            }
          ) : null,
          renderStale(load, handleRetryPlanet),
          load.status === "error" && planet === null ? renderError(load.error ?? NETWORK_ERROR, handleRetryPlanet) : null,
          (load.status === "loading" || load.status === "idle") && planet === null ? renderLoading("\u6B63\u5728\u67E5\u8BE2\u661F\u7403\u2026") : null,
          notFound ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-empty", "data-online-planet-notfound": "true", children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { children: "\u672A\u627E\u5230\u661F\u7403" }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-muted", children: [
              "\u661F\u7A7A\u7801\uFF1A",
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                "button",
                {
                  type: "button",
                  className: "pp-online-code",
                  title: "\u70B9\u51FB\u590D\u5236\u661F\u7A7A\u7801",
                  onClick: () => void handleCopyCode(code),
                  children: code
                }
              )
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "button",
              {
                type: "button",
                className: "pp-online-btn small",
                "data-online-planet-retry": "true",
                onClick: handleRetryPlanet,
                children: "\u91CD\u8BD5"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "button",
              {
                type: "button",
                className: "pp-online-btn small",
                "data-online-planet-change": "true",
                onClick: handleChangePlanetCode,
                children: "\u6362\u4E2A\u661F\u7A7A\u7801"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
              "button",
              {
                type: "button",
                className: "pp-online-btn small",
                "data-online-planet-fallback": "true",
                onClick: () => handleFallbackToItems(code),
                children: "\u6309\u7269\u54C1\u540D\u641C\u7D22"
              }
            )
          ] }) : null,
          found && planet !== null ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-planet-grid", children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: "\u662F\u5426\u516C\u5F00\uFF1A" }),
              (() => {
                const pub = planet.public ?? planet.pub;
                return pub === true ? "\u516C\u5F00" : pub === false ? "\u672A\u516C\u5F00" : "\u2014";
              })()
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: "\u66F4\u65B0\u65F6\u95F4\uFF1A" }),
              formatOnlineTime(planet.updatedAt) || "\u2014"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: "\u661F\u7CFB\u7F16\u53F7\uFF1A" }),
              planet.galaxyId ?? (typeof planet.galaxy === "string" || typeof planet.galaxy === "number" ? String(planet.galaxy) : "\u2014")
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: "\u5C5E\u6027\uFF1A" }),
              typeof planet.spec === "string" && planet.spec !== "" ? planet.spec : "\u2014"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-planet-block", children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: "\u4F5C\u7269\u4EF7\u683C" }),
              planetPriceEntries(planet.prices).length > 0 ? planetPriceEntries(planet.prices).map((entry, index) => /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
                "div",
                {
                  className: "pp-online-quote",
                  "data-online-planet-price": entry.crop,
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { children: entry.crop }),
                    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-price", children: priceText2(entry.price) }),
                    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-muted", children: formatOnlineTime(entry.updatedAt) || "\u2014" }),
                    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-muted", children: typeof entry.source === "string" && entry.source !== "" ? entry.source : "\u2014" })
                  ]
                },
                `${entry.crop}-${index}`
              )) : /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-muted", children: describeUnknown(planet.price) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-planet-block", children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: "\u8D27\u67B6" }),
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { children: listItems(planet.shelves ?? planet.shop).join("\u3001") || "\u2014" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-planet-block", children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: "\u79CD\u5B50\u690D\u682A" }),
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { children: listItems(planet.seeds).join("\u3001") || "\u2014" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-planet-block", children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: "\u5BC4\u552E" }),
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { children: (Array.isArray(planet.consign) ? planet.consign.map(consignEntryLabel) : listItems(planet.consign)).join("\u3001") || "\u2014" }),
              planet.consignAt ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-muted", children: [
                "\u5BC4\u552E\u66F4\u65B0\u65F6\u95F4\uFF1A",
                formatOnlineTime(planet.consignAt) || "\u2014"
              ] }) : null
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-planet-block", children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("strong", { children: "\u6765\u6E90" }),
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { children: Array.isArray(planet.sources) && planet.sources.length > 0 ? planet.sources.join("\u3001") : "\u2014" })
            ] })
          ] }) : null
        ]
      }
    );
  };
  const renderWishlistCheck = (catalogId) => {
    const check = state2.wishlistCheck.items[catalogId];
    const status = check?.status ?? "pending";
    let text;
    if (check === void 0) {
      text = state2.wishlistCheck.running ? "\u68C0\u67E5\u4E2D\u2026" : "\u5C1A\u672A\u68C0\u67E5";
    } else if (check.status === "pending") {
      text = "\u68C0\u67E5\u4E2D\u2026";
    } else if (check.status === "ok") {
      text = `\u6709\u8D27\uFF08\u683C\u8FDE\u5546\u5E97 ${check.shopsCount} \u5BB6 \xB7 \u5BC4\u552E ${check.consignCount} \u6761\uFF09`;
    } else if (check.status === "empty") {
      text = "\u6682\u65E0\u5728\u552E\u6216\u5BC4\u552E";
    } else {
      text = /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
        "\u68C0\u67E5\u5931\u8D25",
        check.error !== null ? `\uFF1A${check.error.message}` : ""
      ] });
    }
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
        "div",
        {
          className: "pp-online-wish-check",
          "data-online-wish-check": catalogId,
          "data-status": status,
          children: text
        }
      ),
      check?.checkedAt ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-muted", "data-online-wish-checked": catalogId, children: [
        "\u4E0A\u6B21\u68C0\u67E5\uFF1A",
        formatOnlineTime(check.checkedAt) || "\u2014"
      ] }) : null,
      (check?.shops ?? []).length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-muted", "data-online-wish-shops": catalogId, children: [
        "\u683C\u8FDE\u5546\u5E97\uFF1A",
        (check?.shops ?? []).map((shop) => /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
          "span",
          {
            "data-online-wish-shop": shop.code,
            style: { marginRight: 8 },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                "button",
                {
                  type: "button",
                  className: "pp-online-code",
                  title: "\u70B9\u51FB\u590D\u5236\u661F\u7A7A\u7801",
                  onClick: () => void handleCopyCode(shop.code),
                  children: shop.code
                }
              ),
              "\uFF08",
              formatOnlineTime(shop.updatedAt) || "\u2014",
              " \xB7 ",
              shop.source ?? "\u2014",
              "\uFF09"
            ]
          },
          shop.code
        ))
      ] }) : null,
      (check?.consign ?? []).length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-muted", "data-online-wish-consigns": catalogId, children: [
        "\u5BC4\u552E\uFF1A",
        (check?.consign ?? []).map((listing) => /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
          "span",
          {
            "data-online-wish-consign": listing.code,
            "data-online-wish-price": listing.price === null || listing.price === void 0 ? void 0 : String(listing.price),
            style: { marginRight: 8 },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                "button",
                {
                  type: "button",
                  className: "pp-online-code",
                  title: "\u70B9\u51FB\u590D\u5236\u661F\u7A7A\u7801",
                  onClick: () => void handleCopyCode(listing.code),
                  children: listing.code
                }
              ),
              listing.price === null || listing.price === void 0 ? "" : ` \xB7 ${listing.price}`,
              "\uFF08",
              formatOnlineTime(listing.updatedAt) || "\u2014",
              " \xB7 ",
              listing.source ?? "\u2014",
              "\uFF09"
            ]
          },
          listing.code
        ))
      ] }) : null
    ] });
  };
  const renderWishlist = () => {
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("section", { className: "pp-online-panel", "data-online-panel": "wishlist", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-head-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("h3", { children: "\u5FC3\u613F\u8E72\u8D27" }),
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
          "button",
          {
            type: "button",
            className: "pp-online-btn small",
            "data-online-wish-refresh": "true",
            onClick: handleRefresh,
            children: "\u5237\u65B0\u68C0\u67E5"
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-note", "data-online-wishlist-note": "true", children: "\u5FC3\u613F\u5355\u53EA\u4FDD\u5B58\u5728\u672C\u8BBE\u5907\uFF0C\u4E0D\u4F1A\u540C\u6B65\u5230\u5176\u5B83\u8BBE\u5907\u6216\u8D26\u53F7\u3002" }),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { style: { height: 10 } }),
      state2.wishlist.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-empty", "data-online-empty": "true", children: "\u5FC3\u613F\u5355\u4E3A\u7A7A\uFF0C\u53EF\u5728\u661F\u6D77\u83DC\u5E02\u6216\u683C\u8FDE\u5546\u5E97\u7684\u7269\u54C1\u641C\u7D22\u7ED3\u679C\u4E2D\u6DFB\u52A0\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("ul", { className: "pp-online-wishes", children: state2.wishlist.map((item) => /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
        "li",
        {
          className: "pp-online-wish",
          "data-online-wishlist-item": item.catalogId,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-head-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-blueprint-title", children: item.title }),
              /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
                "button",
                {
                  type: "button",
                  className: "pp-online-btn small",
                  "data-online-wish-remove": item.catalogId,
                  onClick: () => handleRemoveWish(item.catalogId),
                  children: "\u79FB\u9664"
                }
              )
            ] }),
            renderWishlistCheck(item.catalogId)
          ]
        },
        item.catalogId
      )) })
    ] });
  };
  const overview = state2.overview;
  const overviewData = overview.data;
  const renderOverviewBody = () => {
    return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
      renderStale(overview, handleRetryOverview),
      overview.status === "error" && overviewData === null ? renderError(overview.error ?? NETWORK_ERROR, handleRetryOverview) : null,
      (overview.status === "loading" || overview.status === "idle") && overviewData === null ? renderLoading("\u6B63\u5728\u52A0\u8F7D\u5E02\u96C6\u6982\u51B5\u2026") : null,
      overviewData !== null ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-facts", children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-fact", children: `\u6E38\u620F\u65E5 ${overviewData.gameDay}` }),
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-fact", children: `\u5F53\u671F\u6536\u8D2D\u4F5C\u7269\uFF1A${overviewData.crops.length > 0 ? overviewData.crops.join("\u3001") : "\u2014"}` }),
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-fact", children: `\u6D3B\u8DC3\u661F\u7403\u6570\uFF1A${overviewData.activePlanets}` }),
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "pp-online-fact", children: `\u672C\u6B21\u6570\u636E\u83B7\u53D6\u65F6\u95F4\uFF1A${formatOnlineTime(overview.meta?.fetchedAt) || "\u2014"}` })
        ] }),
        overviewData.cropNote !== "" ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "pp-online-note", children: overviewData.cropNote }) : null
      ] }) : null
    ] });
  };
  const currentSection = effectiveSection;
  return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-root", "data-online-root": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(OnlineStyles, {}),
    hideNav === true ? null : /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("nav", { className: "pp-online-nav", "data-online-nav": "true", "aria-label": "\u5E02\u96C6\u677F\u5757", children: ONLINE_SECTIONS.map(({ id, label }) => {
      const isActive = id === currentSection;
      return /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
        "button",
        {
          type: "button",
          className: "pp-online-nav-btn",
          "data-online-section": id,
          "data-active": isActive ? "true" : "false",
          "aria-current": isActive ? "true" : void 0,
          onClick: () => handleSectionChange(id),
          children: label
        },
        id
      );
    }) }),
    /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-disclaimer", "data-online-disclaimer": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { children: SOURCE_DISCLAIMER }),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { children: CODE_DISCLAIMER })
    ] }),
    !state2.planet.open && state2.copyFeedback !== null ? /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
      "div",
      {
        className: "pp-online-copy-feedback pp-online-copy-toast",
        "data-online-copy-feedback": state2.copyFeedback.ok ? "ok" : "fail",
        role: "status",
        "aria-live": "polite",
        children: state2.copyFeedback.message
      }
    ) : null,
    /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "pp-online-content", "data-online-content": "true", children: [
      currentSection === "market" ? renderMarket() : null,
      currentSection === "shops" ? renderShops() : null,
      currentSection === "consign" ? renderConsign() : null,
      currentSection === "blueprints" ? renderBlueprints() : null,
      currentSection === "wishlist" ? renderWishlist() : null,
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { "data-online-content-end": "true" })
    ] })
  ] });
}

// src/client/views/market-styles.tsx
var import_jsx_runtime21 = require("react/jsx-runtime");
var MARKET_CSS = `
.pp-mkt-root{position:relative;box-sizing:border-box;flex:1 1 auto;min-height:0;height:auto;
  display:flex;flex-direction:column;gap:10px;min-width:0;width:100%;
  overflow-y:auto;overflow-x:hidden;padding:4px 14px 22px;
  color:${C.cream};font-size:12px;line-height:1.55;overflow-wrap:anywhere;
  scrollbar-width:thin;scrollbar-color:rgba(211,188,142,.4) transparent;}
.pp-mkt-root::-webkit-scrollbar{width:6px;}
.pp-mkt-root::-webkit-scrollbar-thumb{background:rgba(211,188,142,.35);border-radius:99px;}
.pp-mkt-root *{box-sizing:border-box;min-width:0;}
.pp-mkt-nav{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:2px 0;}
.pp-mkt-nav [role="tab"]{appearance:none;border:1px solid rgba(245,200,75,.35);border-radius:999px;background:rgba(27,43,74,.75);color:${C.cream};font-size:12px;padding:4px 10px;cursor:pointer;white-space:nowrap;}
.pp-mkt-nav [role="tab"]:hover{background:rgba(85,106,208,.35);}
.pp-mkt-nav [role="tab"][aria-selected="true"]{background:${C.gold};color:${C.night};border-color:${C.gold};font-weight:600;}
.pp-mkt-panel{flex:0 0 auto;display:flex;flex-direction:column;gap:8px;min-width:0;width:100%;}
.pp-mkt-panel[hidden]{display:none;}
.pp-mkt-panel > *{min-width:0;}
.pp-mkt-root .pp-online-root{padding:0;overflow:visible;flex:none;}
@media (max-width:560px){
  .pp-mkt-nav{gap:4px;}
  .pp-mkt-nav [role="tab"]{padding:3px 8px;font-size:11px;}
}
`;
function MarketStyles() {
  return /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("style", { children: MARKET_CSS });
}

// src/client/views/MarketView.tsx
var import_jsx_runtime22 = require("react/jsx-runtime");
var MARKET_VIEW_TABS = [
  { id: "haoxingyou", label: "\u597D\u661F\u53CB\u5E02\u96C6" },
  ...ONLINE_SECTIONS.map(({ id, label }) => ({ id, label }))
];
function isOnlineSection(value) {
  return ONLINE_SECTIONS.some((section) => section.id === value);
}
function isMarketTab(value) {
  return value === "haoxingyou" || isOnlineSection(value);
}
function initialMarketViewState(seed = {}) {
  const tab = isMarketTab(seed.tab) ? seed.tab : "haoxingyou";
  const oldSection = isOnlineSection(seed.oldSection) ? seed.oldSection : tab === "haoxingyou" ? "market" : tab;
  const state2 = { tab, oldSection };
  if (seed.online !== void 0) state2.online = seed.online;
  return state2;
}
function MarketView(props) {
  const { active = true, onOpenProfile } = props;
  const [state2, setState2] = (0, import_react13.useState)(
    () => initialMarketViewState(props.initialState)
  );
  const stateRef = (0, import_react13.useRef)(state2);
  stateRef.current = state2;
  const createdApiRef = (0, import_react13.useRef)(null);
  const api2 = props.api ?? (createdApiRef.current ??= createMarketApiClient());
  const initialLoggedRef = (0, import_react13.useRef)(false);
  (0, import_react13.useEffect)(() => {
    if (initialLoggedRef.current) return;
    initialLoggedRef.current = true;
    writeClientLog("info", "market.tab.select", {
      tab: stateRef.current.tab,
      source: "initial"
    });
  }, []);
  const selectTab = (tab, source) => {
    const prev = stateRef.current;
    const oldSection = tab === "haoxingyou" ? prev.oldSection : tab;
    if (prev.tab === tab && prev.oldSection === oldSection) return;
    const next = { ...prev, tab, oldSection };
    stateRef.current = next;
    setState2(next);
    writeClientLog("info", "market.tab.select", { tab, source });
  };
  const handleOldSectionChange = (section) => {
    selectTab(section, "planet_code");
  };
  const handleTabKeyDown = (event, index) => {
    const key = event.key;
    let nextIndex = null;
    if (key === "ArrowRight") nextIndex = (index + 1) % MARKET_VIEW_TABS.length;
    else if (key === "ArrowLeft") nextIndex = (index - 1 + MARKET_VIEW_TABS.length) % MARKET_VIEW_TABS.length;
    else if (key === "Home") nextIndex = 0;
    else if (key === "End") nextIndex = MARKET_VIEW_TABS.length - 1;
    else if (key === "Enter" || key === " ") nextIndex = index;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextId = MARKET_VIEW_TABS[nextIndex].id;
    selectTab(nextId, "nav");
    document.getElementById(`pp-mkt-tab-${nextId}`)?.focus();
  };
  const showGood = state2.tab === "haoxingyou";
  return /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("div", { className: "pp-mkt-root", "data-market-root": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(MarketStyles, {}),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(
      "nav",
      {
        className: "pp-mkt-nav",
        role: "tablist",
        "aria-label": "\u5E02\u96C6\u677F\u5757",
        "data-market-nav": "true",
        children: MARKET_VIEW_TABS.map(({ id, label }, index) => {
          const selected = state2.tab === id;
          return /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(
            "button",
            {
              type: "button",
              role: "tab",
              id: `pp-mkt-tab-${id}`,
              "data-market-tab": id,
              "aria-selected": selected ? "true" : "false",
              "aria-controls": id === "haoxingyou" ? "pp-mkt-panel-good" : "pp-mkt-panel-online",
              tabIndex: selected ? 0 : -1,
              onKeyDown: (event) => handleTabKeyDown(event, index),
              onClick: () => selectTab(id, "nav"),
              children: label
            },
            id
          );
        })
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(
      "div",
      {
        className: "pp-mkt-panel",
        id: "pp-mkt-panel-good",
        role: "tabpanel",
        "aria-labelledby": "pp-mkt-tab-haoxingyou",
        "data-market-panel": "haoxingyou",
        hidden: !showGood,
        children: /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(
          HaoxingyouMarketView,
          {
            active: active && showGood,
            api: api2,
            onOpenProfile
          }
        )
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(
      "div",
      {
        className: "pp-mkt-panel",
        id: "pp-mkt-panel-online",
        role: "tabpanel",
        "aria-labelledby": `pp-mkt-tab-${state2.oldSection}`,
        "data-market-panel": "online",
        hidden: showGood,
        children: /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(
          OnlineView,
          {
            active: active && !showGood,
            section: state2.oldSection,
            initialState: state2.online,
            hideNav: true,
            onSectionChange: handleOldSectionChange
          }
        )
      }
    )
  ] });
}

// src/shared/codex-match.js
var CATEGORY_ALIASES = Object.freeze({
  \u751F\u7269: Object.freeze(["\u52A8\u7269", "\u9C7C\u7C7B", "\u6606\u866B", "\u751F\u7269"]),
  \u690D\u7269: Object.freeze(["\u4F5C\u7269", "\u82B1\u5349", "\u690D\u7269"]),
  \u83DC\u80B4: Object.freeze(["\u83DC\u54C1", "\u98DF\u8C31", "\u6599\u7406", "\u83DC\u80B4"]),
  \u670D\u9970: Object.freeze(["\u670D\u88C5", "\u88C5\u626E", "\u670D\u9970"]),
  \u5986\u5BB9: Object.freeze(["\u5986\u5BB9"]),
  \u9732\u5361\u679C\u5B9E: Object.freeze(["\u679C\u5B9E", "\u9732\u5361\u679C\u5B9E"]),
  \u5BB6\u5177: Object.freeze(["\u5BB6\u5177"]),
  \u53D1\u578B: Object.freeze(["\u53D1\u578B"]),
  \u6742\u7269: Object.freeze(["\u6750\u6599", "\u6742\u7269"])
});
var CATEGORY_ID_BY_ALIAS = /* @__PURE__ */ new Map();
for (const [categoryId, aliases] of Object.entries(CATEGORY_ALIASES)) {
  for (const alias of aliases) {
    const name2 = normalizeName(alias);
    if (name2 !== "" && !CATEGORY_ID_BY_ALIAS.has(name2)) CATEGORY_ID_BY_ALIAS.set(name2, categoryId);
  }
}
function normalizeName(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
function toFiniteNumber(value) {
  return Number.isFinite(value) ? (
    /** @type {number} */
    value
  ) : 0;
}
function matchCodexProgress(codexCategories, catalogCategories) {
  const categoryIdByName = /* @__PURE__ */ new Map();
  if (Array.isArray(catalogCategories)) {
    for (const category of catalogCategories) {
      if (category === null || typeof category !== "object") continue;
      const categoryId = typeof category.id === "string" ? category.id.trim() : "";
      const name2 = normalizeName(category.name);
      if (categoryId === "" || name2 === "" || categoryIdByName.has(name2)) continue;
      categoryIdByName.set(name2, categoryId);
    }
  }
  const totals = /* @__PURE__ */ new Map();
  const unmatched = [];
  if (Array.isArray(codexCategories)) {
    for (const category of codexCategories) {
      if (category === null || typeof category !== "object") continue;
      const name2 = normalizeName(category.name);
      if (name2 === "") continue;
      const categoryId = categoryIdByName.get(name2) ?? CATEGORY_ID_BY_ALIAS.get(name2);
      if (categoryId === void 0) {
        unmatched.push(String(category.name).trim());
        continue;
      }
      const previous = totals.get(categoryId);
      totals.set(categoryId, {
        cur: (previous?.cur ?? 0) + toFiniteNumber(category.cur),
        total: (previous?.total ?? 0) + toFiniteNumber(category.total)
      });
    }
  }
  return { byCategoryId: Object.fromEntries(totals), unmatched };
}

// src/client/workshop-pane.tsx
var import_react14 = require("react");
var import_react15 = require("react");

// src/client/workshop-api.ts
var WORKSHOP_WAIT_MS = 25e3;
function isRecord6(value) {
  return typeof value === "object" && value !== null;
}
function isAbortError(error) {
  return isRecord6(error) && error.name === "AbortError";
}
function safeEntryUrl(value) {
  if (typeof value !== "string") return null;
  if (!value.startsWith("/petit-workshop/")) return null;
  if (value.startsWith("//")) return null;
  return value;
}
function parseRequest(value) {
  if (value === null || value === void 0) return null;
  if (!isRecord6(value)) return void 0;
  if (value.type !== "open" && value.type !== "focus") return void 0;
  if (typeof value.sessionId !== "string" || value.sessionId.length === 0) return void 0;
  const request = { type: value.type, sessionId: value.sessionId };
  if (typeof value.url === "string") {
    const url = safeEntryUrl(value.url);
    if (url === null) return void 0;
    request.url = url;
  }
  if (typeof value.token === "string") request.token = value.token;
  return request;
}
function parsePollState(value) {
  if (!isRecord6(value)) return null;
  if (typeof value.pageConnected !== "boolean") return null;
  if (typeof value.busy !== "boolean") return null;
  if (typeof value.occupiedByOther !== "boolean") return null;
  return {
    pageConnected: value.pageConnected,
    busy: value.busy,
    occupiedByOther: value.occupiedByOther
  };
}
function entryUrl(sessionId) {
  return `/petit-workshop/api/client/entry?session=${encodeURIComponent(sessionId)}`;
}
function pollUrl(sessionId, waitMs) {
  const wait = Math.max(0, Math.min(WORKSHOP_WAIT_MS, Math.floor(waitMs)));
  return `/petit-workshop/api/client/poll?session=${encodeURIComponent(sessionId)}&wait=${wait}`;
}
async function requestWorkshopEntry(sessionId, options = {}) {
  let response;
  try {
    response = await fetch(entryUrl(sessionId), {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal: options.signal
    });
  } catch (error) {
    if (isAbortError(error)) return { ok: false, kind: "error", status: null, message: "\u5DF2\u53D6\u6D88" };
    return { ok: false, kind: "error", status: null, message: "\u5DE5\u574A\u6682\u65F6\u6253\u4E0D\u5F00\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5" };
  }
  if (response.status === 404) {
    return { ok: false, kind: "plugin_missing", status: 404, message: "\u5DE5\u574A\u670D\u52A1\u4E0D\u53EF\u7528\uFF0C\u8BF7\u91CD\u542F DSH \u540E\u91CD\u8BD5" };
  }
  if (!response.ok) {
    return { ok: false, kind: "error", status: response.status, message: `\u5DE5\u574A\u6682\u65F6\u6253\u4E0D\u5F00\uFF08${response.status}\uFF09\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5` };
  }
  let body;
  try {
    body = await response.json();
  } catch {
    return { ok: false, kind: "error", status: response.status, message: "\u5DE5\u574A\u8FD4\u56DE\u4E86\u65E0\u6CD5\u8BC6\u522B\u7684\u6570\u636E\uFF0C\u8BF7\u91CD\u8BD5" };
  }
  const url = isRecord6(body) ? safeEntryUrl(body.url) : null;
  if (url === null) {
    return { ok: false, kind: "error", status: response.status, message: "\u5DE5\u574A\u8FD4\u56DE\u4E86\u65E0\u6548\u5730\u5740\uFF0C\u8BF7\u91CD\u8BD5" };
  }
  return { ok: true, url, status: response.status };
}
async function requestWorkshopPoll(sessionId, waitMs = WORKSHOP_WAIT_MS, options = {}) {
  let response;
  try {
    response = await fetch(pollUrl(sessionId, waitMs), {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal: options.signal
    });
  } catch (error) {
    if (isAbortError(error)) return { ok: false, kind: "aborted", status: null, reason: "aborted" };
    return { ok: false, kind: "error", status: null, reason: "network" };
  }
  if (response.status === 404) {
    return { ok: false, kind: "plugin_missing", status: 404, reason: "plugin_missing" };
  }
  if (!response.ok) {
    return { ok: false, kind: "error", status: response.status, reason: "http" };
  }
  let body;
  try {
    body = await response.json();
  } catch {
    return { ok: false, kind: "error", status: response.status, reason: "bad_response" };
  }
  if (!isRecord6(body)) {
    return { ok: false, kind: "error", status: response.status, reason: "bad_response" };
  }
  const request = parseRequest(body.request);
  const state2 = parsePollState(body.state);
  if (request === void 0 || state2 === null) {
    return { ok: false, kind: "error", status: response.status, reason: "bad_response" };
  }
  return { ok: true, request, state: state2 };
}

// src/client/workshop-state.ts
var WORKSHOP_NOTICE_TEXT = "\u8C37\u5730\u52A9\u7406\u6B63\u5728\u5DE5\u4F5C\uFF0C\u8BF7\u4E0D\u8981\u5173\u95ED\u6B64\u9875\u9762\uFF0C\u5426\u5219\u65E0\u6CD5\u7EE7\u7EED\u7F16\u8F91";
var WORKSHOP_BUSY_TEXT = "\u6B63\u5728\u64CD\u4F5C\u2026";
var WORKSHOP_PLUGIN_MISSING_TEXT = "\u5DE5\u574A\u670D\u52A1\u4E0D\u53EF\u7528\uFF0C\u8BF7\u91CD\u542F DSH \u540E\u91CD\u8BD5";
var WORKSHOP_OCCUPIED_TEXT = "\u5DE5\u574A\u6B63\u5728\u53E6\u4E00\u4E2A\u4F1A\u8BDD\u4E2D\u4F7F\u7528\uFF0C\u5173\u95ED\u53E6\u4E00\u4E2A\u4F1A\u8BDD\u7684\u5DE5\u574A\u540E\u53EF\u91CD\u8BD5";
var WORKSHOP_SAME_SESSION_IN_USE_TEXT = "\u5DE5\u574A\u6B63\u5728\u6B64\u4F1A\u8BDD\u7684\u53E6\u4E00\u4E2A\u9875\u9762\u6216\u7A97\u53E3\u4E2D\u6253\u5F00\uFF0C\u8BF7\u5148\u5173\u95ED\u6216\u5237\u65B0\u90A3\u4E2A\u9875\u9762\u540E\u518D\u91CD\u8BD5";
var WORKSHOP_VERSION_MISMATCH_TEXT = "\u8BF7\u5237\u65B0\u9875\u9762\u6216\u5347\u7EA7\u5DE5\u574A\u63D2\u4EF6";
var IDLE_POLL_STATE = { pageConnected: false, busy: false, occupiedByOther: false };
function initialState() {
  return {
    tab: "archive",
    activeRequest: null,
    pendingRequest: null,
    pollState: { ...IDLE_POLL_STATE },
    pollMissing: false,
    pollError: false,
    sessionId: null,
    panelMounted: false,
    notice: { busy: false, textKey: "idle" }
  };
}
var state = initialState();
var panelCount = 0;
var listeners = /* @__PURE__ */ new Set();
function setState(patch) {
  const previous = state;
  const next = patch;
  let changed = false;
  for (const key of Object.keys(next)) {
    if (previous[key] !== next[key]) {
      changed = true;
      break;
    }
  }
  if (!changed) return;
  state = { ...state, ...patch };
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
    }
  }
}
function getWorkshopState() {
  return state;
}
function subscribeWorkshopState(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function selectWorkshopTab(tab, source = "click") {
  writeClientLog("info", "workshop.tab.select", { tab, source });
  if (state.tab !== tab) setState({ tab });
}
function setWorkshopPollState(next) {
  const normalized = {
    pageConnected: Boolean(next.pageConnected),
    busy: Boolean(next.busy),
    occupiedByOther: Boolean(next.occupiedByOther)
  };
  const current = state.pollState;
  if (current.pageConnected === normalized.pageConnected && current.busy === normalized.busy && current.occupiedByOther === normalized.occupiedByOther) {
    return;
  }
  const busyChanged = current.busy !== normalized.busy;
  if (!busyChanged) {
    setState({ pollState: normalized });
    return;
  }
  const textKey = normalized.busy ? "busy" : "idle";
  writeClientLog("info", "workshop.notice.state", { busy: normalized.busy, textKey });
  setState({ pollState: normalized, notice: { busy: normalized.busy, textKey } });
}
function mergeActiveRequest(request) {
  return request;
}
function publishWorkshopRequest(request) {
  const panelMounted = panelCount > 0;
  writeClientLog("info", "workshop.autoopen.received", {
    sessionId: request.sessionId,
    requestType: request.type,
    panelMounted
  });
  if (!panelMounted) {
    setState({ pendingRequest: request });
    return;
  }
  const activeRequest = mergeActiveRequest(request);
  writeClientLog("info", "workshop.tab.select", { tab: "workshop", source: "auto" });
  setState({ tab: "workshop", activeRequest, pendingRequest: null });
}
function publishPendingWorkshopRequest(request) {
  const panelMounted = panelCount > 0;
  writeClientLog("info", "workshop.autoopen.received", {
    sessionId: request.sessionId,
    requestType: request.type,
    panelMounted
  });
  setState({ pendingRequest: request });
}
function consumePendingWorkshopRequest() {
  const pending = state.pendingRequest;
  if (pending === null) return null;
  writeClientLog("info", "workshop.autoopen.pending_consumed", { sessionId: pending.sessionId });
  writeClientLog("info", "workshop.tab.select", { tab: "workshop", source: "auto" });
  setState({ pendingRequest: null, activeRequest: pending, tab: "workshop" });
  return pending;
}
function registerWorkshopPanel() {
  panelCount += 1;
  if (panelCount === 1) setState({ panelMounted: true });
  let released = false;
  return () => {
    if (released) return;
    released = true;
    panelCount = Math.max(0, panelCount - 1);
    if (panelCount === 0) {
      setState({ panelMounted: false, activeRequest: null, tab: "archive" });
    }
  };
}
var defaultTimers3 = {
  setTimeout(callback, ms) {
    const handle = globalThis.setTimeout(callback, ms);
    if (handle && typeof handle.unref === "function") handle.unref();
    return handle;
  },
  clearTimeout(handle) {
    globalThis.clearTimeout(handle);
  }
};
function createWorkshopPoller(options) {
  const timers = options.timers ?? defaultTimers3;
  const waitMs = options.waitMs ?? WORKSHOP_WAIT_MS;
  const backgroundWaitMs = Math.max(0, options.backgroundWaitMs ?? 0);
  const backgroundIntervalMs = Math.max(0, options.backgroundIntervalMs ?? 50);
  const tabOpenRetryMs = Math.max(1, options.tabOpenRetryMs ?? 100);
  const tabOpenTimeoutMs = Math.max(tabOpenRetryMs, options.tabOpenTimeoutMs ?? 2e3);
  const retryMs = Math.max(1, options.retryMs ?? 1e3);
  const maxRetryMs = Math.max(retryMs, options.maxRetryMs ?? 3e4);
  const noSessionMs = options.noSessionMs ?? 1e3;
  const poll = options.poll ?? requestWorkshopPoll;
  const publish = options.publish ?? publishWorkshopRequest;
  let disposed = false;
  let started = false;
  let unsubscribe = null;
  let unsubscribeSessions = null;
  let hasDiscoveryTimer = false;
  let discoveryTimer = null;
  let activeSessionId;
  let currentPoll = null;
  const background = {
    timer: null,
    hasTimer: false,
    inFlight: null,
    cursor: null,
    failureCount: 0,
    lastErrorKey: ""
  };
  const pendingTabs = /* @__PURE__ */ new Map();
  function readCurrent() {
    try {
      const value = typeof options.getCurrentSessionId === "function" ? options.getCurrentSessionId() : options.getSessionId();
      return typeof value === "string" && value.length > 0 ? value : void 0;
    } catch {
      return void 0;
    }
  }
  function readSessions(current) {
    const ids = [];
    if (typeof options.listSessions === "function") {
      try {
        for (const id of options.listSessions()) {
          if (typeof id === "string" && id.length > 0) ids.push(id);
        }
      } catch {
      }
    }
    if (current !== void 0 && !ids.includes(current)) ids.push(current);
    return [...new Set(ids)];
  }
  function effectiveCurrent() {
    return readCurrent() ?? activeSessionId;
  }
  function readMountedSession() {
    if (typeof options.getMountedSessionId !== "function") return void 0;
    try {
      const value = options.getMountedSessionId();
      return typeof value === "string" && value.length > 0 ? value : void 0;
    } catch {
      return void 0;
    }
  }
  function tabIsOpen(sessionId, kind) {
    if (typeof options.tabsIn !== "function") return void 0;
    let tabs;
    try {
      tabs = options.tabsIn(sessionId);
    } catch {
      return void 0;
    }
    if (!Array.isArray(tabs)) return false;
    return tabs.some((entry) => typeof entry === "string" ? entry === kind : entry?.kind === kind);
  }
  function clearTimer(handle, has) {
    if (!has) return;
    try {
      timers.clearTimeout(handle);
    } catch {
    }
  }
  function clearDiscoveryTimer() {
    if (!hasDiscoveryTimer) return;
    hasDiscoveryTimer = false;
    const handle = discoveryTimer;
    discoveryTimer = null;
    clearTimer(handle, true);
  }
  function scheduleDiscovery() {
    if (disposed) return;
    clearDiscoveryTimer();
    hasDiscoveryTimer = true;
    discoveryTimer = timers.setTimeout(() => {
      hasDiscoveryTimer = false;
      discoveryTimer = null;
      sync();
    }, noSessionMs);
  }
  function clearCurrentTimer(cp) {
    if (!cp.hasTimer) return;
    cp.hasTimer = false;
    const handle = cp.timer;
    cp.timer = null;
    clearTimer(handle, true);
  }
  function scheduleCurrent(cp, ms) {
    if (disposed || currentPoll !== cp) return;
    if (cp.inFlight) return;
    clearCurrentTimer(cp);
    cp.hasTimer = true;
    cp.timer = timers.setTimeout(() => {
      cp.hasTimer = false;
      cp.timer = null;
      void tickCurrent(cp);
    }, ms);
  }
  function stopCurrent(abort) {
    const cp = currentPoll;
    if (cp === null) return;
    currentPoll = null;
    clearCurrentTimer(cp);
    if (abort && cp.controller !== null) {
      cp.controller.abort();
      cp.controller = null;
    }
  }
  function ensureCurrent(sessionId) {
    if (currentPoll !== null && currentPoll.sessionId === sessionId) return;
    stopCurrent(true);
    const cp = {
      sessionId,
      controller: null,
      timer: null,
      hasTimer: false,
      inFlight: false,
      failureCount: 0,
      lastErrorKey: ""
    };
    currentPoll = cp;
    void tickCurrent(cp);
  }
  function clearBackgroundTimer() {
    if (!background.hasTimer) return;
    background.hasTimer = false;
    const handle = background.timer;
    background.timer = null;
    clearTimer(handle, true);
  }
  function scheduleBackground(ms) {
    if (disposed) return;
    if (background.inFlight !== null) return;
    clearBackgroundTimer();
    background.hasTimer = true;
    background.timer = timers.setTimeout(() => {
      background.hasTimer = false;
      background.timer = null;
      void tickBackground();
    }, ms);
  }
  function backgroundSessionIds() {
    const current = effectiveCurrent();
    return readSessions(current).filter((id) => id !== current);
  }
  function stopBackground(abort) {
    clearBackgroundTimer();
    if (abort && background.inFlight !== null) {
      const controller = background.inFlight.controller;
      background.inFlight = null;
      controller.abort();
    }
  }
  function clearPendingTab(entry) {
    if (!entry.hasTimer) return;
    entry.hasTimer = false;
    const handle = entry.timer;
    entry.timer = null;
    clearTimer(handle, true);
  }
  function removePendingTab(sessionId) {
    const entry = pendingTabs.get(sessionId);
    if (entry === void 0) return;
    clearPendingTab(entry);
    pendingTabs.delete(sessionId);
  }
  function finishTabOpen(entry, ok, extra = {}) {
    clearPendingTab(entry);
    if (pendingTabs.get(entry.sessionId) === entry) pendingTabs.delete(entry.sessionId);
    writeClientLog(ok ? "info" : "warn", "workshop.autoopen.open_tab", {
      sessionId: entry.sessionId,
      kind: entry.kind,
      ok,
      ...extra
    });
  }
  function scheduleTabOpen(sessionId, kind) {
    removePendingTab(sessionId);
    const entry = {
      sessionId,
      kind,
      attempts: 0,
      maxAttempts: Math.max(1, Math.ceil(tabOpenTimeoutMs / tabOpenRetryMs)),
      timer: null,
      hasTimer: false,
      openedAfterMount: false
    };
    pendingTabs.set(sessionId, entry);
    const attempt = () => {
      if (disposed || pendingTabs.get(sessionId) !== entry) return;
      if (entry.attempts >= entry.maxAttempts) {
        finishTabOpen(entry, false, { reason: "timeout" });
        return;
      }
      entry.attempts += 1;
      const already = tabIsOpen(sessionId, kind);
      if (already === true) {
        finishTabOpen(entry, true, { existing: true });
        return;
      }
      const mounted = readMountedSession();
      if (already === void 0 && mounted !== void 0 && mounted !== sessionId) {
        entry.hasTimer = true;
        entry.timer = timers.setTimeout(() => {
          entry.hasTimer = false;
          entry.timer = null;
          attempt();
        }, tabOpenRetryMs);
        return;
      }
      if (already === void 0 && mounted === sessionId && entry.openedAfterMount) {
        finishTabOpen(entry, true);
        return;
      }
      if (typeof options.openTabIn !== "function") {
        finishTabOpen(entry, false, { reason: "no_open_tab" });
        return;
      }
      try {
        options.openTabIn(sessionId, kind);
      } catch {
        finishTabOpen(entry, false, { reason: "threw" });
        return;
      }
      if (already === void 0 && mounted === sessionId) entry.openedAfterMount = true;
      const opened = tabIsOpen(sessionId, kind);
      if (opened === true) {
        finishTabOpen(entry, true);
        return;
      }
      if (opened === void 0 && already === void 0 && mounted === void 0) {
        if (entry.attempts < entry.maxAttempts) {
          entry.hasTimer = true;
          entry.timer = timers.setTimeout(() => {
            entry.hasTimer = false;
            entry.timer = null;
            attempt();
          }, tabOpenRetryMs);
          return;
        }
        finishTabOpen(entry, true);
        return;
      }
      if (opened === void 0 && mounted === sessionId) {
        if (entry.attempts < entry.maxAttempts) {
          entry.hasTimer = true;
          entry.timer = timers.setTimeout(() => {
            entry.hasTimer = false;
            entry.timer = null;
            attempt();
          }, tabOpenRetryMs);
          return;
        }
        finishTabOpen(entry, true);
        return;
      }
      if (entry.attempts >= entry.maxAttempts) {
        finishTabOpen(entry, false, { reason: "timeout" });
        return;
      }
      entry.hasTimer = true;
      entry.timer = timers.setTimeout(() => {
        entry.hasTimer = false;
        entry.timer = null;
        attempt();
      }, tabOpenRetryMs);
    };
    attempt();
  }
  function openCurrentTab(sessionId, kind) {
    removePendingTab(sessionId);
    let ok = false;
    if (typeof options.openTabIn === "function") {
      try {
        options.openTabIn(sessionId, kind);
        ok = true;
      } catch {
        ok = false;
      }
    }
    writeClientLog(ok ? "info" : "warn", "workshop.autoopen.open_tab", {
      sessionId,
      kind,
      ok
    });
  }
  function handleRequest(request, pollState) {
    const kind = "planet";
    const current = effectiveCurrent();
    if (request.sessionId === current) {
      openCurrentTab(request.sessionId, kind);
      try {
        publish(request);
      } catch {
      }
      return false;
    }
    let switched = false;
    if (typeof options.openSession === "function") {
      try {
        options.openSession(request.sessionId);
        switched = true;
      } catch {
        switched = false;
      }
      writeClientLog(switched ? "info" : "warn", "workshop.autoopen.open_session", {
        sessionId: request.sessionId,
        ok: switched
      });
    }
    if (switched && pollState) {
      setWorkshopPollState(pollState);
    }
    try {
      publishPendingWorkshopRequest(request);
    } catch {
    }
    if (switched) {
      scheduleTabOpen(request.sessionId, kind);
    } else {
      writeClientLog("warn", "workshop.autoopen.open_tab", {
        sessionId: request.sessionId,
        kind,
        ok: false,
        reason: "not_switched"
      });
    }
    return switched;
  }
  async function tickCurrent(cp) {
    if (disposed || currentPoll !== cp || cp.inFlight) return;
    const sessionId = cp.sessionId;
    const controller = new AbortController();
    cp.controller = controller;
    cp.inFlight = true;
    let result;
    try {
      result = await poll(sessionId, waitMs, { signal: controller.signal });
    } catch {
      result = { ok: false, kind: "error", status: null, reason: "network" };
    }
    if (disposed || currentPoll !== cp || cp.controller !== controller) return;
    cp.controller = null;
    cp.inFlight = false;
    if (effectiveCurrent() !== sessionId) return;
    if (!result.ok) {
      const reason = result.reason;
      const key = `${result.status}:${reason}`;
      if (key !== cp.lastErrorKey) {
        cp.lastErrorKey = key;
        writeClientLog("warn", "workshop.poll.error", { sessionId, status: result.status, reason });
      }
      if (result.kind === "plugin_missing") setState({ pollMissing: true, pollError: false });
      else setState({ pollMissing: false, pollError: true });
      const delay = Math.min(maxRetryMs, retryMs * 2 ** Math.min(cp.failureCount, 30));
      cp.failureCount += 1;
      scheduleCurrent(cp, delay);
      return;
    }
    cp.failureCount = 0;
    cp.lastErrorKey = "";
    setState({ pollMissing: false, pollError: false, sessionId });
    if (result.request !== null) handleRequest(result.request, result.state);
    if (disposed || currentPoll !== cp || effectiveCurrent() !== sessionId) return;
    setWorkshopPollState(result.state);
    scheduleCurrent(cp, 0);
  }
  async function tickBackground() {
    if (disposed || background.inFlight !== null) return;
    const ids = backgroundSessionIds();
    if (ids.length === 0) return;
    let index = 0;
    if (background.cursor !== null) {
      const position = ids.indexOf(background.cursor);
      index = position === -1 ? 0 : (position + 1) % ids.length;
    }
    const sessionId = ids[index];
    background.cursor = sessionId;
    const controller = new AbortController();
    background.inFlight = { sessionId, controller };
    let result;
    try {
      result = await poll(sessionId, backgroundWaitMs, { signal: controller.signal });
    } catch {
      result = { ok: false, kind: "error", status: null, reason: "network" };
    }
    if (disposed || background.inFlight?.controller !== controller) return;
    background.inFlight = null;
    const effective = effectiveCurrent();
    const stillBackground = sessionId !== effective && readSessions(effective).includes(sessionId);
    if (!stillBackground) {
      scheduleBackground(0);
      return;
    }
    if (!result.ok) {
      const reason = result.reason;
      const key = `${sessionId}:${result.status}:${reason}`;
      if (key !== background.lastErrorKey) {
        background.lastErrorKey = key;
        writeClientLog("warn", "workshop.poll.error", { sessionId, status: result.status, reason });
      }
      const delay = Math.min(maxRetryMs, retryMs * 2 ** Math.min(background.failureCount, 30));
      background.failureCount += 1;
      scheduleBackground(delay);
      return;
    }
    background.failureCount = 0;
    background.lastErrorKey = "";
    if (result.request !== null) handleRequest(result.request, result.state);
    if (disposed) return;
    scheduleBackground(backgroundIntervalMs);
  }
  function sync() {
    if (disposed) return;
    const current = readCurrent();
    const ids = readSessions(current);
    if (ids.length === 0) {
      stopCurrent(true);
      stopBackground(true);
      for (const sessionId of [...pendingTabs.keys()]) removePendingTab(sessionId);
      background.cursor = null;
      clearDiscoveryTimer();
      activeSessionId = void 0;
      if (state.sessionId !== null) setState({ sessionId: null });
      scheduleDiscovery();
      return;
    }
    clearDiscoveryTimer();
    const wanted = new Set(ids);
    for (const sessionId of [...pendingTabs.keys()]) {
      if (!wanted.has(sessionId)) removePendingTab(sessionId);
    }
    const effective = current ?? (state.sessionId !== null && ids.includes(state.sessionId) ? state.sessionId : ids[0]);
    activeSessionId = effective;
    if (effective !== void 0 && state.sessionId !== effective) setState({ sessionId: effective });
    if (background.inFlight !== null && (background.inFlight.sessionId === effective || !wanted.has(background.inFlight.sessionId))) {
      const controller = background.inFlight.controller;
      background.inFlight = null;
      clearBackgroundTimer();
      controller.abort();
    }
    if (effective !== void 0) ensureCurrent(effective);
    if (backgroundSessionIds().length > 0) {
      clearBackgroundTimer();
      if (background.inFlight === null) void tickBackground();
    } else {
      clearBackgroundTimer();
    }
  }
  return {
    start() {
      if (started || disposed) return;
      started = true;
      if (typeof options.subscribeSession === "function") {
        try {
          unsubscribe = options.subscribeSession(sync);
        } catch {
          unsubscribe = null;
        }
      }
      if (typeof options.subscribeSessions === "function") {
        try {
          unsubscribeSessions = options.subscribeSessions(sync);
        } catch {
          unsubscribeSessions = null;
        }
      }
      sync();
    },
    stop() {
      disposed = true;
      started = false;
      if (unsubscribe !== null) {
        try {
          unsubscribe();
        } catch {
        }
        unsubscribe = null;
      }
      if (unsubscribeSessions !== null) {
        try {
          unsubscribeSessions();
        } catch {
        }
        unsubscribeSessions = null;
      }
      stopCurrent(true);
      stopBackground(true);
      for (const sessionId of [...pendingTabs.keys()]) removePendingTab(sessionId);
      background.cursor = null;
      clearDiscoveryTimer();
    }
  };
}

// src/client/workshop-pane.tsx
var import_jsx_runtime23 = require("react/jsx-runtime");
var WORKSHOP_PANE_STYLES = `
.pp-workshop-root{display:flex;flex:1;min-height:0;flex-direction:column;gap:8px;padding:0 12px 12px;}
.pp-workshop-notice{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 12px;border-radius:10px;
  background:rgba(18,35,60,.42);border:1px solid rgba(211,188,142,.42);color:#FBF3E2;font-size:11.5px;line-height:1.5;}
.pp-workshop-notice-busy{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:99px;
  background:rgba(245,200,75,.16);color:#F5C84B;font-weight:700;}
.pp-workshop-body{position:relative;display:flex;flex:1;min-height:0;flex-direction:column;}
.pp-workshop-body iframe{flex:1;width:100%;height:100%;min-height:0;border:0;border-radius:12px;background:#0f1c30;}
.pp-workshop-loading{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;}
.pp-workshop-card{display:flex;flex:1;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:10px;padding:24px;}
.pp-workshop-banner{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;border-radius:10px;
  background:rgba(245,200,75,.12);border:1px solid rgba(245,200,75,.4);color:#FBF3E2;font-size:12px;}
`;
function WorkshopPane({ sessionId }) {
  const store = (0, import_react15.useSyncExternalStore)(subscribeWorkshopState, getWorkshopState, getWorkshopState);
  const [phase, setPhase] = (0, import_react14.useState)("loading");
  const [src, setSrc] = (0, import_react14.useState)(null);
  const [readySession, setReadySession] = (0, import_react14.useState)(null);
  const [srcKey, setSrcKey] = (0, import_react14.useState)(0);
  const [errorText, setErrorText] = (0, import_react14.useState)("");
  const [frameLoaded, setFrameLoaded] = (0, import_react14.useState)(false);
  const [keepFrame, setKeepFrame] = (0, import_react14.useState)(false);
  const iframeRef = (0, import_react14.useRef)(null);
  const mountedRef = (0, import_react14.useRef)(true);
  const entrySeq = (0, import_react14.useRef)(0);
  const lastStateKeyRef = (0, import_react14.useRef)("");
  const lastMountKeyRef = (0, import_react14.useRef)("");
  const activeRequest = store.activeRequest;
  const effectiveSession = (typeof sessionId === "string" && sessionId.length > 0 ? sessionId : void 0) ?? activeRequest?.sessionId ?? store.sessionId ?? null;
  (0, import_react14.useEffect)(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      entrySeq.current += 1;
    };
  }, []);
  const loadEntry = (0, import_react14.useCallback)(
    async (targetSession) => {
      const seq = entrySeq.current + 1;
      entrySeq.current = seq;
      setErrorText("");
      setKeepFrame(false);
      setPhase("loading");
      const result = await requestWorkshopEntry(targetSession);
      if (!mountedRef.current || entrySeq.current !== seq) return;
      writeClientLog(result.ok ? "info" : "warn", "workshop.entry.requested", {
        sessionId: targetSession,
        status: result.status
      });
      if (!result.ok) {
        setKeepFrame(false);
        if (result.kind === "plugin_missing") {
          setPhase("plugin_missing");
          return;
        }
        setErrorText(result.message ?? "\u5DE5\u574A\u6682\u65F6\u6253\u4E0D\u5F00\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
        setPhase("error");
        return;
      }
      const latest = getWorkshopState();
      if (latest.pollState.occupiedByOther) {
        setKeepFrame(false);
        setPhase("occupied");
        return;
      }
      if (latest.pollMissing) {
        setKeepFrame(false);
        setPhase("plugin_missing");
        return;
      }
      setSrc(result.url);
      setSrcKey((key) => key + 1);
      setReadySession(targetSession);
      setFrameLoaded(false);
      if (latest.pollError) {
        setErrorText("\u5DE5\u574A\u8FDE\u63A5\u6682\u65F6\u4E2D\u65AD\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
        setKeepFrame(true);
        setPhase("error");
        return;
      }
      setKeepFrame(false);
      setPhase("ready");
    },
    []
  );
  (0, import_react14.useEffect)(() => {
    if (store.pollMissing) {
      setKeepFrame(false);
      setPhase("plugin_missing");
      return;
    }
    if (store.pollState.occupiedByOther) {
      setKeepFrame(false);
      setPhase("occupied");
      return;
    }
    const liveFrame2 = src !== null && readySession === effectiveSession && (phase === "ready" || phase === "error" && keepFrame);
    if (store.pollError) {
      setErrorText("\u5DE5\u574A\u8FDE\u63A5\u6682\u65F6\u4E2D\u65AD\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
      setKeepFrame(liveFrame2);
      setPhase("error");
      return;
    }
    if (activeRequest !== null && activeRequest.sessionId === effectiveSession) {
      if (activeRequest.type === "focus") {
        if (liveFrame2) {
          setKeepFrame(false);
          setPhase("ready");
          return;
        }
        if (store.pollState.pageConnected) {
          setKeepFrame(false);
          setPhase("in_use");
          return;
        }
        setKeepFrame(false);
        if (effectiveSession !== null) void loadEntry(effectiveSession);
        return;
      }
      if (activeRequest.url) {
        if (liveFrame2 && src === activeRequest.url) {
          setKeepFrame(false);
          setPhase("ready");
          return;
        }
        setSrc(activeRequest.url);
        setSrcKey((key) => key + 1);
        setReadySession(activeRequest.sessionId);
        setFrameLoaded(false);
        setErrorText("");
        setKeepFrame(false);
        setPhase("ready");
        return;
      }
    }
    if (liveFrame2) {
      setKeepFrame(false);
      setPhase("ready");
      return;
    }
    if (phase === "version_mismatch") return;
    if (effectiveSession !== null) {
      void loadEntry(effectiveSession);
      return;
    }
    setPhase("loading");
  }, [
    activeRequest?.sessionId,
    activeRequest?.url,
    activeRequest?.type,
    effectiveSession,
    loadEntry,
    readySession,
    src,
    store.pollError,
    store.pollMissing,
    store.pollState.pageConnected,
    store.pollState.occupiedByOther
  ]);
  (0, import_react14.useEffect)(() => {
    const key = `${effectiveSession ?? ""}:${phase}:${srcKey}`;
    if (lastStateKeyRef.current === key) return;
    lastStateKeyRef.current = key;
    const level = phase === "error" || phase === "plugin_missing" ? "warn" : "info";
    writeClientLog(level, "workshop.state", { kind: phase, sessionId: effectiveSession });
  }, [effectiveSession, phase, srcKey]);
  (0, import_react14.useEffect)(() => {
    if (phase !== "ready" || src === null) return;
    const key = `${effectiveSession ?? ""}:${srcKey}`;
    if (lastMountKeyRef.current === key) return;
    lastMountKeyRef.current = key;
    writeClientLog("info", "workshop.iframe.mount", { sessionId: effectiveSession, lazy: true });
  }, [effectiveSession, phase, src, srcKey]);
  (0, import_react14.useEffect)(() => {
    setFrameLoaded(false);
  }, [src, srcKey]);
  (0, import_react14.useEffect)(() => {
    const frame = iframeRef.current;
    if (frame === null) return;
    const onError = () => {
      setKeepFrame(false);
      setErrorText("\u5DE5\u574A\u9875\u9762\u52A0\u8F7D\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
      setPhase("error");
    };
    frame.addEventListener("error", onError);
    return () => frame.removeEventListener("error", onError);
  }, [effectiveSession, phase, readySession, src, srcKey]);
  (0, import_react14.useEffect)(() => {
    if (typeof window === "undefined") return;
    const onMessage = (event) => {
      const frame = iframeRef.current;
      const frameWindow = frame?.contentWindow ?? null;
      if (event.origin !== window.location.origin) return;
      if (frameWindow === null || event.source !== frameWindow) return;
      const data = event.data;
      if (typeof data !== "object" || data === null) return;
      const record = data;
      if (record.type === "petit-workshop:version-mismatch") {
        setKeepFrame(false);
        setPhase("version_mismatch");
        return;
      }
      if (record.type !== "petit-workshop:need-entry") return;
      const msgSession = typeof record.sessionId === "string" && record.sessionId.length > 0 ? record.sessionId : effectiveSession;
      if (msgSession === null || effectiveSession === null || msgSession !== effectiveSession) return;
      writeClientLog("info", "workshop.iframe.need_entry", { sessionId: msgSession });
      void loadEntry(msgSession);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [effectiveSession, loadEntry]);
  function retry() {
    if (effectiveSession === null) {
      setPhase("loading");
      return;
    }
    if (phase === "in_use" && store.pollState.pageConnected && store.activeRequest?.type === "focus" && store.activeRequest.sessionId === effectiveSession) {
      setPhase("in_use");
      return;
    }
    void loadEntry(effectiveSession);
  }
  const noticeBusy = store.notice.busy;
  const liveFrame = src !== null && readySession === effectiveSession && (phase === "ready" || phase === "error" && keepFrame);
  return /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "pp-workshop-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("style", { children: WORKSHOP_PANE_STYLES }),
    /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "pp-workshop-notice", role: "status", "aria-live": "polite", "aria-atomic": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("span", { children: WORKSHOP_NOTICE_TEXT }),
      noticeBusy ? /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("span", { className: "pp-workshop-notice-busy", children: WORKSHOP_BUSY_TEXT }) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "pp-workshop-body", children: [
      phase === "loading" ? /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { className: "pp-scroll pp-scroll-center", children: /* @__PURE__ */ (0, import_jsx_runtime23.jsx)(Spinner, {}) }) : null,
      phase === "error" && !liveFrame ? /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "pp-workshop-card", children: [
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { className: "pp-bind-title", children: "\u5DE5\u574A\u6682\u65F6\u6253\u4E0D\u5F00" }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { className: "pp-muted", children: errorText }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("button", { type: "button", className: "pp-btn", onClick: retry, children: "\u91CD\u8BD5" })
      ] }) : null,
      phase === "error" && liveFrame ? /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "pp-workshop-banner", role: "alert", children: [
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("span", { children: errorText || "\u5DE5\u574A\u8FDE\u63A5\u6682\u65F6\u4E2D\u65AD\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5" }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("button", { type: "button", className: "pp-btn", onClick: retry, children: "\u91CD\u8BD5" })
      ] }) : null,
      phase === "plugin_missing" ? /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "pp-workshop-card", children: [
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { className: "pp-bind-title", children: "\u5DE5\u574A\u4E0D\u53EF\u7528" }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { className: "pp-muted", children: WORKSHOP_PLUGIN_MISSING_TEXT }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("button", { type: "button", className: "pp-btn", onClick: retry, children: "\u91CD\u8BD5" })
      ] }) : null,
      phase === "occupied" ? /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "pp-workshop-card", children: [
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { className: "pp-bind-title", children: "\u5DE5\u574A\u6B63\u5728\u4F7F\u7528\u4E2D" }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { className: "pp-muted", children: WORKSHOP_OCCUPIED_TEXT }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("button", { type: "button", className: "pp-btn", onClick: retry, children: "\u91CD\u8BD5" })
      ] }) : null,
      phase === "in_use" ? /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "pp-workshop-card", children: [
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { className: "pp-bind-title", children: "\u5DE5\u574A\u6B63\u5728\u4F7F\u7528\u4E2D" }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { className: "pp-muted", children: WORKSHOP_SAME_SESSION_IN_USE_TEXT }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("button", { type: "button", className: "pp-btn", onClick: retry, children: "\u91CD\u8BD5" })
      ] }) : null,
      phase === "version_mismatch" ? /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "pp-workshop-card", children: [
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { className: "pp-bind-title", children: "\u5DE5\u574A\u7248\u672C\u4E0D\u5339\u914D" }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { className: "pp-muted", children: WORKSHOP_VERSION_MISMATCH_TEXT }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("button", { type: "button", className: "pp-btn", onClick: retry, children: "\u91CD\u8BD5" })
      ] }) : null,
      liveFrame && src !== null ? /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)(import_jsx_runtime23.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)(
          "iframe",
          {
            ref: iframeRef,
            title: "\u8C37\u5730\u5DE5\u574A",
            src,
            sandbox: "allow-scripts allow-same-origin allow-forms allow-downloads",
            referrerPolicy: "same-origin",
            onLoad: () => setFrameLoaded(true)
          },
          srcKey
        ),
        !frameLoaded && phase === "ready" ? /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { className: "pp-workshop-loading", children: /* @__PURE__ */ (0, import_jsx_runtime23.jsx)(Spinner, {}) }) : null
      ] }) : null
    ] })
  ] });
}

// src/client/panel.tsx
var import_jsx_runtime24 = require("react/jsx-runtime");
var TABS = [
  { tab: "archive", label: "\u6863\u6848" },
  { tab: "codex", label: "\u56FE\u9274" },
  { tab: "guide", label: "\u653B\u7565" },
  { tab: "online", label: "\u5E02\u96C6" },
  { tab: "workshop", label: "\u5DE5\u574A" }
];
function currentTab() {
  return getWorkshopState().tab;
}
function Panel({ sessionId }) {
  const [status, setStatus] = (0, import_react16.useState)("checking");
  const [archive, setArchive] = (0, import_react16.useState)(null);
  const [error, setError] = (0, import_react16.useState)("");
  const [busy, setBusy] = (0, import_react16.useState)(false);
  const tab = (0, import_react16.useSyncExternalStore)(subscribeWorkshopState, currentTab, currentTab);
  const [workshopVisited, setWorkshopVisited] = (0, import_react16.useState)(false);
  const [catalog, setCatalog] = (0, import_react16.useState)(null);
  const [catalogStatus, setCatalogStatus] = (0, import_react16.useState)("idle");
  const [catalogError, setCatalogError] = (0, import_react16.useState)("");
  const [flowers, setFlowers] = (0, import_react16.useState)(null);
  const [flowersStatus, setFlowersStatus] = (0, import_react16.useState)("idle");
  const [flowersError, setFlowersError] = (0, import_react16.useState)("");
  const [fishing, setFishing] = (0, import_react16.useState)(null);
  const [fishingBusy, setFishingBusy] = (0, import_react16.useState)(false);
  const [fishingError, setFishingError] = (0, import_react16.useState)("");
  const fishingSeq = (0, import_react16.useRef)(0);
  const [money, setMoney] = (0, import_react16.useState)(null);
  const [moneyBusy, setMoneyBusy] = (0, import_react16.useState)(false);
  const [moneyError, setMoneyError] = (0, import_react16.useState)("");
  const moneySeq = (0, import_react16.useRef)(0);
  const [starsea, setStarsea] = (0, import_react16.useState)(null);
  const [starseaBusy, setStarseaBusy] = (0, import_react16.useState)(false);
  const [starseaError, setStarseaError] = (0, import_react16.useState)("");
  const starseaSeq = (0, import_react16.useRef)(0);
  (0, import_react16.useEffect)(() => {
    const unregister = registerWorkshopPanel();
    consumePendingWorkshopRequest();
    return unregister;
  }, []);
  (0, import_react16.useEffect)(() => {
    if (tab === "workshop" && !workshopVisited) setWorkshopVisited(true);
  }, [tab, workshopVisited]);
  function onTabKeyDown(event, index) {
    const current = TABS[index];
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectWorkshopTab(current.tab, "keyboard");
      return;
    }
    let nextIndex = -1;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = TABS.length - 1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const next = TABS[nextIndex];
    selectWorkshopTab(next.tab, "keyboard");
    document.getElementById(`pp-tab-${next.tab}`)?.focus();
  }
  const loadArchive = (0, import_react16.useCallback)(async () => {
    setBusy(true);
    const result = await api.archive();
    setBusy(false);
    if (!result.ok) {
      if (result.error.kind === "auth") {
        setStatus("unbound");
        setArchive(null);
        return;
      }
      setError(result.error.message);
      setStatus("failed");
      return;
    }
    setArchive(result.archive);
    setStatus("ready");
  }, []);
  const loadCatalog = (0, import_react16.useCallback)(async (force = false) => {
    setCatalogStatus("loading");
    setCatalogError("");
    const result = await api.catalog(force);
    if (!result.ok) {
      setCatalogError(result.error.message);
      setCatalogStatus("failed");
      return;
    }
    setCatalog(result.catalog);
    setCatalogStatus("ready");
  }, []);
  const loadFlowers = (0, import_react16.useCallback)(async (force = false) => {
    setFlowersStatus("loading");
    setFlowersError("");
    const result = await api.flowers(force);
    if (!result.ok) {
      setFlowersError(result.error.message);
      setFlowersStatus("failed");
      return;
    }
    setFlowers(result.flowers);
    setFlowersStatus("ready");
  }, []);
  const loadFishing = (0, import_react16.useCallback)(async (force = false) => {
    if (fishing !== null || fishingBusy) return;
    const seq = fishingSeq.current + 1;
    fishingSeq.current = seq;
    setFishingBusy(true);
    setFishingError("");
    const result = await api.fishing(force);
    if (fishingSeq.current !== seq) return;
    setFishingBusy(false);
    if (!result.ok) {
      setFishingError(result.error.message);
      return;
    }
    setFishing(result.fishing);
    setFishingError("");
  }, [fishing, fishingBusy]);
  const loadMoney = (0, import_react16.useCallback)(async (force = false) => {
    if (money !== null || moneyBusy) return;
    const seq = moneySeq.current + 1;
    moneySeq.current = seq;
    setMoneyBusy(true);
    setMoneyError("");
    const result = await api.money(force);
    if (moneySeq.current !== seq) return;
    setMoneyBusy(false);
    if (!result.ok) {
      setMoneyError(result.error.message);
      return;
    }
    setMoney(result.money);
    setMoneyError("");
  }, [money, moneyBusy]);
  const loadStarsea = (0, import_react16.useCallback)(async (force = false) => {
    if (starsea !== null || starseaBusy) return;
    const seq = starseaSeq.current + 1;
    starseaSeq.current = seq;
    setStarseaBusy(true);
    setStarseaError("");
    writeClientLog("info", "starsea.load.start", { force });
    const result = await api.starsea(force);
    if (starseaSeq.current !== seq) return;
    setStarseaBusy(false);
    if (!result.ok) {
      writeClientLog("warn", "starsea.load.failed", { message: result.error.message, force });
      setStarseaError(result.error.message);
      return;
    }
    writeClientLog("info", "starsea.load.done", { version: result.starsea.version });
    setStarsea(result.starsea);
    setStarseaError("");
  }, [starsea, starseaBusy]);
  (0, import_react16.useEffect)(() => {
    let cancelled = false;
    void (async () => {
      const result = await api.state();
      if (cancelled) return;
      if (!result.ok) {
        setError(result.error.message);
        setStatus("failed");
        return;
      }
      if (!result.bound) {
        setStatus("unbound");
        return;
      }
      await loadArchive();
    })();
    return () => {
      cancelled = true;
    };
  }, [loadArchive]);
  (0, import_react16.useEffect)(() => {
    if (tab !== "codex" || catalogStatus !== "idle") return;
    void loadCatalog();
  }, [tab, catalogStatus, loadCatalog]);
  (0, import_react16.useEffect)(() => {
    if (tab !== "guide" || flowersStatus !== "idle") return;
    void loadFlowers();
  }, [tab, flowersStatus, loadFlowers]);
  (0, import_react16.useEffect)(() => {
    if (tab !== "guide" || money !== null || moneyBusy || moneyError !== "") return;
    void loadMoney();
  }, [tab, money, moneyBusy, moneyError, loadMoney]);
  const progress = (0, import_react16.useMemo)(() => {
    if (catalog === null || archive?.codex == null) return void 0;
    const matched = matchCodexProgress(archive.codex.categories, catalog.categories);
    return Object.keys(matched.byCategoryId).length === 0 ? void 0 : matched.byCategoryId;
  }, [archive, catalog]);
  const handleBound = (0, import_react16.useCallback)(
    (_next) => {
      void loadArchive();
    },
    [loadArchive]
  );
  async function logout() {
    setBusy(true);
    await api.logout();
    setBusy(false);
    setArchive(null);
    setStatus("unbound");
  }
  return /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "pp-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(PanelStyles, {}),
    /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("style", { children: PANEL_TAB_STYLES }),
    /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "pp-stars" }),
    /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "pp-glow" }),
    /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "pp-top", children: [
      /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("img", { className: "pp-logo", src: LOGO_DATA_URL, alt: "\u661F\u5E03\u8C37\u5730" }),
      /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "pp-tabs", role: "tablist", "aria-label": "\u661F\u5E03\u8C37\u5730\u9762\u677F", children: TABS.map((entry, index) => /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
        "button",
        {
          id: `pp-tab-${entry.tab}`,
          type: "button",
          role: "tab",
          "aria-controls": `pp-pane-${entry.tab}`,
          "aria-selected": tab === entry.tab,
          className: "pp-tab",
          "data-active": tab === entry.tab ? "true" : "false",
          onClick: () => selectWorkshopTab(entry.tab, "click"),
          onKeyDown: (event) => onTabKeyDown(event, index),
          children: entry.label
        },
        entry.tab
      )) }),
      /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "pp-top-actions", children: [
        tab === "codex" ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
          "button",
          {
            type: "button",
            className: "pp-iconbtn",
            title: "\u5237\u65B0\u56FE\u9274",
            disabled: catalogStatus === "loading",
            onClick: () => void loadCatalog(true),
            children: "\u21BB"
          }
        ) : null,
        tab === "archive" && status === "ready" && archive !== null ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
          "button",
          {
            type: "button",
            className: "pp-iconbtn",
            title: "\u5237\u65B0\u6863\u6848",
            disabled: busy,
            onClick: () => void loadArchive(),
            children: "\u21BB"
          }
        ) : null,
        tab === "archive" && (status === "ready" || status === "unbound") ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
          "button",
          {
            type: "button",
            className: "pp-iconbtn",
            title: status === "ready" ? "\u89E3\u9664\u7ED1\u5B9A" : "\u91CD\u65B0\u68C0\u67E5",
            onClick: () => void logout(),
            children: status === "ready" ? "\u23FB" : "\u21BA"
          }
        ) : null
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(AssistantNotice, {}),
    /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "pp-panes", children: [
      /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { id: "pp-pane-archive", role: "tabpanel", "aria-labelledby": "pp-tab-archive", className: "pp-pane", hidden: tab !== "archive", children: /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: status === "unbound" ? "pp-scroll pp-scroll-center" : "pp-scroll", children: [
        status === "checking" ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(Spinner, {}) : null,
        status === "unbound" ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(BindView, { onBound: handleBound }) : null,
        status === "ready" && archive !== null ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(Archive, { archive, busy, onRefresh: () => void loadArchive(), onLogout: () => void logout() }) : null,
        status === "failed" ? /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "pp-card pp-card-pad pp-fade", children: [
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "pp-bind-title", children: "\u6682\u65F6\u8BFB\u4E0D\u5230\u6863\u6848" }),
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "pp-muted", style: { margin: "8px 0 14px" }, children: error }),
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("button", { type: "button", className: "pp-btn", onClick: () => void loadArchive(), children: "\u91CD\u8BD5" })
        ] }) : null
      ] }) }),
      /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { id: "pp-pane-codex", role: "tabpanel", "aria-labelledby": "pp-tab-codex", className: "pp-pane", hidden: tab !== "codex", children: [
        catalog !== null ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
          CodexView,
          {
            catalog,
            progress,
            onExit: () => selectWorkshopTab("archive", "click")
          }
        ) : null,
        catalog === null && (catalogStatus === "idle" || catalogStatus === "loading") ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(Spinner, {}) : null,
        catalogStatus === "failed" ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "pp-scroll", children: /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "pp-card pp-card-pad pp-fade", children: [
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "pp-bind-title", children: "\u56FE\u9274\u6682\u65F6\u6253\u4E0D\u5F00" }),
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "pp-muted", style: { margin: "8px 0 14px" }, children: catalogError }),
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("button", { type: "button", className: "pp-btn", onClick: () => void loadCatalog(true), children: "\u91CD\u8BD5" })
        ] }) }) : null
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { id: "pp-pane-guide", role: "tabpanel", "aria-labelledby": "pp-tab-guide", className: "pp-pane", hidden: tab !== "guide", children: [
        flowers !== null ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
          GuideFlow,
          {
            flowers,
            fishing,
            fishingBusy,
            fishingError,
            money,
            moneyBusy,
            moneyError,
            starsea,
            starseaBusy,
            starseaError,
            onRequestFishing: () => {
              if (fishing === null) void loadFishing(false);
            },
            onRetryFishing: () => void loadFishing(true),
            onRequestMoney: () => {
              if (money === null) void loadMoney(false);
            },
            onRetryMoney: () => void loadMoney(true),
            onRequestStarsea: () => {
              writeClientLog("info", "starsea.open", { cached: starsea != null });
              if (starsea === null) void loadStarsea(false);
            },
            onRetryStarsea: () => void loadStarsea(true)
          }
        ) : null,
        flowers === null && (flowersStatus === "idle" || flowersStatus === "loading") ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(Spinner, {}) : null,
        flowersStatus === "failed" ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "pp-scroll", children: /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "pp-card pp-card-pad pp-fade", children: [
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "pp-bind-title", children: "\u653B\u7565\u6682\u65F6\u6253\u4E0D\u5F00" }),
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "pp-muted", style: { margin: "8px 0 14px" }, children: flowersError }),
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("button", { type: "button", className: "pp-btn", onClick: () => void loadFlowers(true), children: "\u91CD\u8BD5" })
        ] }) }) : null
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { id: "pp-pane-online", role: "tabpanel", "aria-labelledby": "pp-tab-online", className: "pp-pane", hidden: tab !== "online", children: /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
        MarketView,
        {
          active: tab === "online",
          onOpenProfile: () => selectWorkshopTab("archive", "click")
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { id: "pp-pane-workshop", role: "tabpanel", "aria-labelledby": "pp-tab-workshop", className: "pp-pane", hidden: tab !== "workshop", children: workshopVisited || tab === "workshop" ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(WorkshopPane, { sessionId }) : null })
    ] })
  ] });
}
var PANEL_TAB_STYLES = `
.pp-tabs{display:flex;align-items:center;gap:2px;margin-left:10px;padding:2px;border-radius:99px;
  background:rgba(18,35,60,.38);border:1px solid rgba(211,188,142,.45);}
.pp-tab{appearance:none;border:0;background:transparent;color:rgba(251,243,226,.72);
  font:inherit;font-size:11.5px;line-height:1;letter-spacing:.6px;padding:6px 11px;border-radius:99px;cursor:pointer;
  white-space:nowrap;
  transition:background .18s ease,color .18s ease;}
.pp-tab:hover{color:#FBF3E2;}
.pp-tab[data-active="true"]{background:rgba(245,200,75,.14);color:#FBF3E2;font-weight:700;
  box-shadow:inset 0 0 0 1.5px #F5C84B;}
[data-petit-planet-assistant-notice]{flex:0 0 auto;margin:0 12px;}
[data-petit-planet-assistant-notice]:empty{display:none;}
.pp-panes{display:flex;flex:1;min-height:0;flex-direction:column;}
.pp-pane{display:flex;flex:1;min-height:0;flex-direction:column;}
.pp-pane[hidden]{display:none;}
/* A module view inside a pane must be a bounded flex child; otherwise its
   100%-height root resolves against auto height and the page cannot scroll. */
.pp-pane > .pp-flower-root{flex:1 1 auto;height:auto;min-height:0;}
`;

// src/client/index.tsx
var import_jsx_runtime25 = require("react/jsx-runtime");
var name = "petit-planet";
var inject = ["slots", "sidebarRight", "sidebarRightTabs"];
var KIND = "planet";
var TAB_ID = "dsh-petit-planet";
var ENTRY_ID = "petit-planet-entry";
var LOG_PREFIX2 = "[petit-planet]";
function hasWorkspaceService(ctx) {
  try {
    if (typeof ctx.get !== "function") return false;
    return Boolean(ctx.get("workspaces"));
  } catch {
    return false;
  }
}
function logIconEffect(action, workspaceServiceAvailable) {
  emitClientLog(
    "info",
    `${LOG_PREFIX2} event=assistant.icon.effect action=${action} workspaceServiceAvailable=${workspaceServiceAvailable}`
  );
}
var noSubscription = () => () => {
};
function readableSessionId(snapshot) {
  if (typeof snapshot === "string") return snapshot.length > 0 ? snapshot : void 0;
  if (snapshot !== null && typeof snapshot === "object") {
    const key = snapshot.key;
    if (typeof key === "string" && key.length > 0) return key;
  }
  return void 0;
}
function readableSessionIds(snapshot) {
  const ids = [];
  if (snapshot !== null && typeof snapshot === "object") {
    const byId = snapshot.byId;
    if (byId !== null && typeof byId === "object" && !Array.isArray(byId)) {
      for (const key of Object.keys(byId)) {
        if (key.length > 0) ids.push(key);
      }
    }
    const list = snapshot.ids;
    if (Array.isArray(list)) {
      for (const item of list) if (typeof item === "string" && item.length > 0) ids.push(item);
    }
  }
  if (Array.isArray(snapshot)) {
    for (const item of snapshot) {
      if (typeof item === "string" && item.length > 0) ids.push(item);
      else if (item !== null && typeof item === "object") {
        const id = item.id;
        if (typeof id === "string" && id.length > 0) ids.push(id);
      }
    }
  }
  return [...new Set(ids)];
}
function resolveSessionListSource(ctx) {
  try {
    const services = [safeGet2(ctx, "sessions"), ctx.sessions];
    for (const service of services) {
      const list = service?.list;
      if (list === null || typeof list !== "object") continue;
      const snapshot = list;
      if (typeof snapshot.getSnapshot !== "function") continue;
      const read = snapshot.getSnapshot;
      const subscribeSessions = typeof snapshot.subscribe === "function" ? (listener) => snapshot.subscribe(listener) : noSubscription;
      return {
        listSessions: () => readableSessionIds(read.call(snapshot)),
        subscribeSessions
      };
    }
  } catch {
  }
  return void 0;
}
function resolveWorkshopSessionSource(ctx) {
  const listSource = resolveSessionListSource(ctx);
  const withList = (getSessionId, subscribe) => ({ getSessionId, subscribe, ...listSource ?? {} });
  try {
    const service = typeof ctx.get === "function" ? ctx.get("uiSession") : void 0;
    const current = service?.adapter?.current;
    if (current !== null && typeof current === "object") {
      const snapshot = current;
      if (typeof snapshot.getSnapshot === "function") {
        const read = snapshot.getSnapshot;
        const subscribe = typeof snapshot.subscribe === "function" ? (listener) => snapshot.subscribe(listener) : noSubscription;
        return withList(() => readableSessionId(read.call(snapshot)), subscribe);
      }
    }
  } catch {
  }
  try {
    const mounted = ctx.sidebarRight?.mounted;
    if (mounted !== null && typeof mounted === "object") {
      const snapshot = mounted;
      if (typeof snapshot.getSnapshot === "function") {
        const read = snapshot.getSnapshot;
        const subscribe = typeof snapshot.subscribe === "function" ? (listener) => snapshot.subscribe(listener) : noSubscription;
        return withList(() => readableSessionId(read.call(snapshot)), subscribe);
      }
    }
  } catch {
  }
  try {
    const services = [safeGet2(ctx, "sessions"), ctx.sessions];
    for (const service of services) {
      const list = service?.list;
      if (list === null || typeof list !== "object") continue;
      const snapshot = list;
      if (typeof snapshot.getSnapshot !== "function") continue;
      const read = snapshot.getSnapshot;
      const getSessionId = () => {
        const value = read.call(snapshot);
        if (value !== null && typeof value === "object") {
          const record = value;
          for (const candidate of [record.activeId, record.selectedId, record.currentId, record.current]) {
            if (typeof candidate === "string" && candidate.length > 0) return candidate;
          }
        }
        if (Array.isArray(value)) {
          const active = value.find(
            (item) => item !== null && typeof item === "object" && item.active === true
          );
          if (active && typeof active.id === "string" && active.id.length > 0) return active.id;
        }
        return void 0;
      };
      const subscribe = typeof snapshot.subscribe === "function" ? (listener) => snapshot.subscribe(listener) : noSubscription;
      return withList(getSessionId, subscribe);
    }
  } catch {
  }
  return withList(() => void 0, noSubscription);
}
function safeGet2(ctx, name2) {
  try {
    if (typeof ctx.get !== "function") return void 0;
    return ctx.get(name2);
  } catch {
    return void 0;
  }
}
function PanelTitle() {
  return /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("span", { style: { display: "inline-flex", alignItems: "center", gap: 6 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("img", { src: ICON_DATA_URL, alt: "", style: { width: 14, height: 14, borderRadius: "50%" } }),
    "\u661F\u5E03\u8C37\u5730"
  ] });
}
function apply(ctx) {
  ctx.effect(
    () => ctx.sidebarRightTabs.register({
      id: TAB_ID,
      kind: KIND,
      priority: "extension",
      title: () => "\u661F\u5E03\u8C37\u5730"
    }),
    "petit-planet: sidebar tab type"
  );
  ctx.effect(
    () => ctx.slots.inject(
      "sidebar.right.pane.tab",
      () => ctx.slots.register({ name: "sidebar.right.pane.tab", key: TAB_ID }, Panel)
    ),
    "petit-planet: sidebar tab body"
  );
  ctx.effect(
    () => ctx.slots.inject(
      "sidebar.right.pane.tab.title",
      () => ctx.slots.register({ name: "sidebar.right.pane.tab.title", key: TAB_ID }, PanelTitle)
    ),
    "petit-planet: sidebar tab title"
  );
  function HeaderEntry() {
    return /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(
      "button",
      {
        type: "button",
        title: "\u661F\u5E03\u8C37\u5730",
        "aria-label": "\u6253\u5F00\u661F\u5E03\u8C37\u5730\u6863\u6848",
        onClick: () => ctx.sidebarRight.openTab(KIND),
        style: {
          width: 28,
          height: 28,
          padding: 0,
          border: "1px solid rgba(211,188,142,.45)",
          borderRadius: "50%",
          overflow: "hidden",
          background: "rgba(251,243,226,.08)",
          cursor: "pointer",
          display: "inline-grid",
          placeItems: "center",
          lineHeight: 0
        },
        children: /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("img", { src: ICON_DATA_URL, alt: "", style: { width: "100%", height: "100%", objectFit: "cover" } })
      }
    );
  }
  ctx.effect(
    () => ctx.slots.inject(
      "conversation.session.header.utilities",
      () => ctx.slots.register(
        { name: "conversation.session.header.utilities", id: ENTRY_ID, order: -100 },
        HeaderEntry
      )
    ),
    "petit-planet: header entry"
  );
  ctx.effect(() => {
    logIconEffect("mount", hasWorkspaceService(ctx));
    const dispose = installAssistantIcon(ctx);
    let disposed = false;
    return () => {
      if (disposed) return;
      disposed = true;
      try {
        dispose();
      } finally {
        logIconEffect("dispose", hasWorkspaceService(ctx));
      }
    };
  }, "petit-planet: assistant workspace icon");
  ctx.effect(() => {
    const source = resolveWorkshopSessionSource(ctx);
    const sidebar = ctx.sidebarRight;
    const readWorkspace = () => safeGet2(ctx, "uiWorkspace") ?? ctx.uiWorkspace;
    const poller = createWorkshopPoller({
      getSessionId: source.getSessionId,
      subscribeSession: source.subscribe,
      listSessions: source.listSessions,
      subscribeSessions: source.subscribeSessions,
      openTabIn: typeof sidebar.openTabIn === "function" ? (sessionId, kind) => sidebar.openTabIn(sessionId, kind) : void 0,
      openSession: (sessionId) => {
        const workspace = readWorkspace();
        if (workspace === void 0 || typeof workspace.openSession !== "function") {
          throw new Error("uiWorkspace.openSession is unavailable");
        }
        workspace.openSession(sessionId);
      },
      // `tabsIn` returns [] before the session's sidebar store is adopted,
      // which lets the poller wait for adoption instead of calling openTabIn
      // once into a no-op.
      tabsIn: typeof sidebar.tabsIn === "function" ? (sessionId) => sidebar.tabsIn(sessionId) : void 0,
      getMountedSessionId: typeof sidebar.mounted?.getSnapshot === "function" ? () => sidebar.mounted.getSnapshot() : void 0
    });
    poller.start();
    let disposed = false;
    return () => {
      if (disposed) return;
      disposed = true;
      poller.stop();
    };
  }, "petit-planet: workshop poller");
}

		return module.exports;
	}
});
