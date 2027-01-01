const audioTypes = ["audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg"];
const maxAudio = 1124900;
export function isMedia(value) {
  if (typeof value !== "string" || value.length > 1500000) return false;
  const prefix = /^data:(?:image\/jpeg|audio\/(?:webm|mp4|ogg|mpeg));base64,/.exec(value);
  if (!prefix) return false;
  const body = value.slice(prefix[0].length);
  return body.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(body);
}

function element(parent, name, cls) {
  const node = document.createElement(name);
  if (cls) node.className = cls;
  parent.append(node);
  return node;
}
function button(parent, label, action, cls) {
  const b = element(parent, "button", cls);
  b.type = "button";
  b.textContent = label;
  b.onclick = action;
  return b;
}

export function showMedia(root, media, remove) {
  if (!media.length) return;
  const list = element(root, "div", "attachments");
  media.forEach((value, i) => {
    if (!isMedia(value)) return;
    const frame = element(list, "div", "attachment");
    const picture = value.startsWith("data:image/");
    const player = element(frame, picture ? "img" : "audio");
    if (picture) {
      player.alt = "Фото " + (i + 1);
      player.loading = "lazy";
    } else {
      player.controls = true;
      player.preload = "none";
      player.setAttribute("aria-label", "Аудио " + (i + 1));
    }
    player.src = value;
    if (remove)
      button(frame, "×", () => remove(i), "media-remove").setAttribute(
        "aria-label",
        "Удалить вложение " + (i + 1)
      );
  });
}

async function photo(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 20000000)
    throw Error("Выберите JPEG, PNG или WebP до 20 МБ.");
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    for (const edge of [1400, 1000, 720, 480, 320]) {
      const ratio = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const value = canvas.toDataURL("image/jpeg", 0.79);
      if (value.length < 265000) return value;
    }
  } catch {
    throw Error("Не удалось прочитать фото.");
  } finally {
    URL.revokeObjectURL(image.src);
  }
  throw Error("Выберите фото меньшего размера.");
}

function sound(blob) {
  const type = blob.type.split(";")[0];
  if (!audioTypes.includes(type) || !blob.size || blob.size > maxAudio)
    throw Error("Нужен звук WebM, MP4, OGG или MP3 до 1 МБ.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error("Не удалось прочитать аудио."));
    reader.readAsDataURL(blob.slice(0, blob.size, type));
  });
}

export function mediaEditor(root, initial = [], notify, onChange) {
  const values = [...initial];
  const preview = element(root, "div");
  const controls = element(root, "div", "media-controls");
  const input = element(controls, "input");
  input.type = "file";
  input.accept = ["image/jpeg", "image/png", "image/webp", ...audioTypes].join(",");
  input.hidden = true;
  input.multiple = true;
  const pick = button(controls, "Файл", () => input.click());
  const mic = button(controls, "Записать", () => {
    if (recorder?.state === "recording") recorder.stop();
    else process(record);
  });
  const status = element(root, "small", "media-status");
  status.setAttribute("role", "status");
  const supported = navigator.mediaDevices?.getUserMedia && window.MediaRecorder;
  let busy = false,
    disposed = false,
    recorder,
    timer,
    stream;

  function update() {
    const recording = recorder?.state === "recording";
    pick.disabled = busy || values.length >= 4;
    mic.disabled = !supported || (pick.disabled && !recording);
    mic.textContent = recording ? "Остановить" : "Записать";
    status.textContent = recording
      ? "Идёт запись · до 60 секунд"
      : busy
        ? "Подготовка…"
        : values.length + " / 4 · Фото или звук" + (supported ? "" : " · Микрофон недоступен");
  }
  function render() {
    onChange?.(values);
    preview.replaceChildren();
    showMedia(preview, values, (i) => {
      values.splice(i, 1);
      render();
      pick.focus();
    });
    update();
  }
  function release() {
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
  }
  async function record() {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (disposed) return;
    const mimeType = audioTypes.find((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw Error("В этом браузере доступна только загрузка аудио.");
    recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 });
    const blob = await new Promise((resolve, reject) => {
      const chunks = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onerror = () => reject(Error("Запись прервана."));
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      recorder.start();
      timer = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 60000);
      update();
    });
    release();
    return [await sound(blob)];
  }
  async function process(work) {
    if (busy || disposed) return;
    busy = true;
    update();
    try {
      const result = await work();
      if (disposed) return;
      if (values.length + result.length > 4 || !result.every(isMedia))
        throw Error("Проверьте размер и формат вложений.");
      values.push(...result);
      render();
    } catch (e) {
      if (!disposed) notify(e instanceof DOMException ? "Проверьте доступ к микрофону." : e.message);
    } finally {
      release();
      recorder = stream = null;
      busy = false;
      if (!disposed) update();
    }
  }
  input.onchange = () => {
    const files = [...input.files];
    input.value = "";
    if (files.length + values.length > 4) return notify("До четырёх вложений на запись.");
    process(async () => {
      const result = [];
      for (const file of files)
        result.push(await (file.type.startsWith("audio/") ? sound(file) : photo(file)));
      return result;
    });
  };
  render();
  return {
    read() {
      if (busy) throw Error("Остановите запись и дождитесь обработки вложений.");
      return [...values];
    },
    destroy() {
      disposed = true;
      if (recorder?.state === "recording") recorder.stop();
      release();
      root.querySelectorAll("audio").forEach((a) => a.pause());
      root.replaceChildren();
    },
  };
}
