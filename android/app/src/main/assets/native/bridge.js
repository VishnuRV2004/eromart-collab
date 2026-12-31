// Runs before the register's own code, in every frame. It maps the browser features that
// Android's WebView lacks (printing, downloads, backup folders) onto WebBridge.kt.
(() => {
  const native = window.EromartNative;
  if (!native) return;

  if (window !== window.top) {
    // Report printing builds a hidden frame and prints that instead of the page.
    window.print = () => {
      // Unpaid bills are printed from a hidden frame too, and belong on the receipt printer.
      const paper = window.frameElement?.dataset.receiptPaper;
      const html = document.body.innerHTML;
      const page = '<!doctype html>' + document.documentElement.outerHTML;
      const title = document.title;
      // This frame is removed once printing starts, and its own connection to Android goes with it.
      const main = window.top.EromartNative;
      const sent = paper && window.top.eromartAndroid?.receiptPrinter?.({
        paper, html: () => html, system: () => main.printHtml(page, title),
      });
      if (!sent) native.printHtml('<!doctype html>' + document.documentElement.outerHTML, document.title);
      setTimeout(() => window.dispatchEvent(new Event('afterprint')), 0);
    };
    return;
  }

  const chunkSize = 3 * 128 * 1024; // A multiple of 3, so base64 chunks join without padding.
  const base64 = blob => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  async function send(blob) {
    const id = native.beginFile();
    if (!id) throw new Error('This device has no free space for the file.');
    for (let start = 0; start < blob.size; start += chunkSize) {
      if (!native.appendFile(id, await base64(blob.slice(start, start + chunkSize)))) {
        throw new Error('This device has no free space for the file.');
      }
    }
    return id;
  }

  // Downloads: the register clicks a detached <a download> that points at a blob.
  const blobs = new Map();
  const createObjectURL = URL.createObjectURL.bind(URL);
  const revokeObjectURL = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = object => {
    const url = createObjectURL(object);
    if (object instanceof Blob) blobs.set(url, object);
    return url;
  };
  URL.revokeObjectURL = url => { blobs.delete(url); revokeObjectURL(url); };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    const blob = this.hasAttribute('download') && blobs.get(this.href);
    if (!blob) return click.call(this);
    const name = this.download || 'eromart-export';
    send(blob).then(id => native.saveFile(id, name, blob.type.split(';')[0]), () => native.saveFailed());
  };

  window.print = () => {
    const receipt = document.querySelector('#printout');
    const sent = window.eromartAndroid.receiptPrinter?.({
      paper: receipt.dataset.paper,
      html: () => receipt.innerHTML,
      system: html => { receipt.innerHTML = html; native.print(document.title); },
    });
    if (!sent) native.print(document.title);
  };

  // Bluetooth receipt printer. Android answers through printerAllowed and printerDone below.
  let allowed;
  let lastJob = 0;
  const jobs = new Map();
  const printer = {
    state: () => JSON.parse(native.printerState()),
    allow: () => new Promise(resolve => { allowed?.(false); allowed = resolve; native.allowPrinter(); }),
    openBluetooth: () => native.openBluetoothSettings(),
    openPermissions: () => native.openAppSettings(),
    // Resolves to '' once sent, or to a problem code from BluetoothPrinter.kt.
    print: (address, base64, { pauseMs, printMs }) => new Promise(resolve => {
      const job = String(++lastJob);
      jobs.set(job, resolve);
      native.printBytes(job, address, base64, pauseMs, printMs);
    }),
  };
  window.open = url => { native.openLink(new URL(url, location.href).href); return null; };

  // Automatic backup folder, shaped like the browser's FileSystemDirectoryHandle.
  const folder = name => name ? {
    name,
    queryPermission: async () => native.backupFolderReady() ? 'granted' : 'denied',
    requestPermission: async () => native.backupFolderReady() ? 'granted' : 'denied',
    getFileHandle: async file => ({
      createWritable: async () => {
        let id = '';
        return {
          write: async text => { id = await send(new Blob([text])); },
          close: async () => { if (!native.writeBackup(id, file)) throw new Error('The backup could not be written.'); },
          abort: async () => {},
        };
      },
    }),
  } : undefined;
  let folderPicked;
  window.showDirectoryPicker = () => new Promise((resolve, reject) => {
    folderPicked?.('');
    folderPicked = name => {
      folderPicked = undefined;
      if (name) resolve(folder(name));
      else reject(new DOMException('No folder chosen', 'AbortError'));
    };
    native.pickBackupFolder();
  });

  // The register redraws its menu on every action, so put the menu's scroll position back.
  let menuPosition = [0, 0];
  let menuPage = '';
  function settleMenu() {
    const bar = document.querySelector('.sidebar');
    if (!bar || bar.dataset.settled) return;
    bar.dataset.settled = 'true';
    const list = bar.querySelector('nav');
    bar.scrollLeft = menuPosition[0];
    list.scrollTop = menuPosition[1];
    const current = list.querySelector('[aria-current=page]');
    if (current && current.dataset.page !== menuPage) current.scrollIntoView({ block: 'nearest', inline: 'center' });
    if (current) menuPage = current.dataset.page;
    menuPosition = [bar.scrollLeft, list.scrollTop];
    bar.addEventListener('scroll', () => { menuPosition[0] = bar.scrollLeft; }, { passive: true });
    list.addEventListener('scroll', () => { menuPosition[1] = list.scrollTop; }, { passive: true });
  }
  // On phones the bill sits below the whole menu, so keep its total and a shortcut in reach.
  const billBar = document.createElement('button');
  function updateBillBar() {
    const cart = document.querySelector('#app .cart');
    const lines = cart ? [...cart.querySelectorAll('.cart-lines .stepper span')] : [];
    const total = cart?.querySelector('.total b')?.textContent;
    const count = lines.reduce((value, line) => value + (Number(line.textContent) || 0), 0);
    const hidden = !count || !total || cart.getBoundingClientRect().top < innerHeight - 140;
    if (billBar.hidden !== hidden) billBar.hidden = hidden;
    const label = `${count} ${count === 1 ? 'item' : 'items'} · ${total}`;
    if (!hidden && billBar.firstChild.textContent !== label) billBar.firstChild.textContent = label;
  }
  function startBillBar() {
    billBar.type = 'button';
    billBar.className = 'android-bill-bar';
    billBar.hidden = true;
    billBar.append(document.createElement('span'), 'View bill');
    billBar.onclick = () => document.querySelector('#app .cart')?.scrollIntoView({ behavior: 'smooth' });
    document.body.append(billBar);
    let queued = false;
    const queue = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; updateBillBar(); });
    };
    new MutationObserver(queue).observe(document.querySelector('#app'), { childList: true, subtree: true, characterData: true });
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(native.styles());
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    new MutationObserver(settleMenu).observe(document.querySelector('#app'), { childList: true });
    settleMenu();
    startBillBar();
  });

  const roots = () => [document, ...[...document.querySelectorAll('main *')].map(node => node.shadowRoot).filter(Boolean)];
  window.eromartAndroid = {
    version: native.version(),
    accountServer: native.accountServer(),
    backupFolder: async () => folder(native.backupFolderName()),
    forgetBackupFolder: async () => native.forgetBackupFolder(),
    folderPicked: name => folderPicked?.(name),
    printer,
    printReport({page, title, paper, receiptHtml}) {
      const system = () => {
        if (paper === '58 mm' || paper === '80 mm') native.printRollHtml(page, title, paper);
        else native.printHtml(page, title);
      };
      const sent = receiptHtml && this.receiptPrinter?.({paper, html: () => receiptHtml, system});
      if (!sent) system();
    },
    printerAllowed: granted => { allowed?.(granted); allowed = undefined; },
    printerDone: (job, problem) => { jobs.get(job)?.(problem); jobs.delete(job); },
    // Back closes the topmost dialog, then returns to the first page. False means leave the app.
    back() {
      const escape = target => target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      const dialog = roots().flatMap(root => [...root.querySelectorAll('dialog[open]')]).pop();
      if (dialog) {
        if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
        return true;
      }
      for (const root of roots()) {
        const overlay = root.querySelector('.overlay:not([hidden])');
        if (overlay) { escape(overlay); return true; }
      }
      const expanded = document.querySelector('.kitchen-display.expanded');
      if (expanded) { escape(expanded); return true; }
      const home = document.querySelector('.sidebar [data-page]');
      if (!home || home.hasAttribute('aria-current')) return false;
      home.click();
      return true;
    },
  };
})();
