(function () {
  "use strict";
  const root = document.getElementById("app");
  const CHUNK = 20 * 1024 * 1024;
  let state = { apps: [], nextCode: "a", site: {}, editing: null };

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (sel) => root.querySelector(sel);
  const size = (b) => !b ? "—" : b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.ceil(b / 1024) + " KB";

  async function api(path, opts = {}) {
    const res = await fetch(path, { credentials: "same-origin", ...opts, headers: { ...(opts.json ? { "content-type": "application/json" } : {}), ...(opts.headers || {}) }, body: opts.json ? JSON.stringify(opts.json) : opts.body });
    let data = {};
    try { data = await res.json(); } catch {}
    if (res.status === 401 && path !== "/api/login") { showLogin(); throw new Error("سجّل الدخول من جديد"); }
    if (!res.ok) throw new Error(data.error || "خطأ " + res.status);
    return data;
  }

  function showLogin(error) {
    root.innerHTML = `<div class="login panel"><h2>دخول لوحة التطبيقات</h2>
      <form id="lf"><label>كلمة المرور</label><input type="password" id="pw" autocomplete="current-password" required autofocus>
      <div class="actions"><button class="btn" type="submit">دخول</button></div><div class="msg err" id="lm">${esc(error || "")}</div></form></div>`;
    $("#lf").onsubmit = async (e) => {
      e.preventDefault();
      try { await api("/api/login", { method: "POST", json: { password: $("#pw").value } }); load(); }
      catch (err) { $("#lm").textContent = err.message; }
    };
  }

  async function load() {
    try {
      const d = await api("/api/apps");
      state.apps = d.apps; state.nextCode = d.nextCode; state.site = d.site;
      render();
    } catch (e) { if (!/سجّل/.test(e.message)) showLogin(e.message); }
  }

  // The editor is its own page (#edit): the phone/browser back button returns to the list.
  function openEditor(a) {
    state.editing = a;
    if (location.hash !== "#edit") history.pushState({ edit: 1 }, "", "#edit");
    render(); window.scrollTo(0, 0);
  }
  function closeEditor(reload) {
    state.editing = null;
    if (location.hash === "#edit") history.back();
    if (reload) load(); else render();
    window.scrollTo(0, 0);
  }
  if (location.hash === "#edit") history.replaceState(null, "", location.pathname);
  window.addEventListener("popstate", () => { if (location.hash !== "#edit" && state.editing) { state.editing = null; render(); } });

  function render() {
    const a = state.editing;
    if (a) {
      root.innerHTML = `<div class="bar"><h1>${a.new ? "تطبيق جديد" : "تعديل التطبيق"}</h1>
        <div class="actions" style="margin:0"><button class="btn ghost small" id="backBtn">→ رجوع للقائمة</button></div></div>
        ${editor(a)}`;
      $("#backBtn").onclick = () => closeEditor(false);
      bindEditor(a);
      return;
    }
    root.innerHTML = `
      <div class="bar"><h1>لوحة التطبيقات</h1>
        <button class="menu-btn" id="menuBtn" type="button" aria-label="القائمة">☰</button></div>
      <div class="side-shade" id="shade"></div>
      <aside class="side" id="side">
        <div class="side-title">القائمة</div>
        <button class="side-item" id="newBtn" type="button"><span>＋</span>تطبيق جديد</button>
        <a class="side-item" href="/" target="_blank"><span>🌐</span>فتح الموقع</a>
        <button class="side-item" id="setBtn" type="button"><span>⚙️</span>الإعدادات</button>
        <button class="side-item out" id="outBtn" type="button"><span>⎋</span>خروج</button>
      </aside>
      <div class="panel" id="settings" hidden>
        <h2>إعدادات الموقع</h2>
        <div class="row"><div><label>عنوان الموقع</label><input id="sTitle" value="${esc(state.site.title)}"></div>
        <div><label>الوصف تحت العنوان</label><input id="sSub" value="${esc(state.site.subtitle)}"></div></div>
        <div class="actions"><button class="btn small" id="sSave">حفظ</button></div>
        <h2 style="margin-top:20px">تغيير كلمة المرور</h2>
        <div class="row"><div><label>الحالية</label><input type="password" id="pCur"></div>
        <div><label>الجديدة (8 أحرف أو أكثر)</label><input type="password" id="pNew"></div></div>
        <div class="actions"><button class="btn small" id="pSave">تغيير</button></div>
        <div class="msg" id="sMsg"></div>
      </div>
      <div class="panel"><h2>التطبيقات (${state.apps.length})</h2>
        ${state.apps.length ? table() : '<p class="empty">لا توجد تطبيقات. اضغط «تطبيق جديد».</p>'}
      </div>`;
    $("#newBtn").onclick = () => openEditor({ new: true, code: state.nextCode, visible: true, sort: 0 });
    $("#outBtn").onclick = async () => { await api("/api/logout", { method: "POST" }).catch(() => {}); showLogin(); };
    const side = $("#side"), shade = $("#shade");
    const closeSide = () => { side.classList.remove("open"); shade.classList.remove("open"); };
    $("#menuBtn").onclick = () => { side.classList.add("open"); shade.classList.add("open"); };
    shade.onclick = closeSide;
    side.querySelectorAll(".side-item").forEach((x) => x.addEventListener("click", closeSide));
    $("#setBtn").onclick = () => { const st = $("#settings"); st.hidden = !st.hidden; if (!st.hidden) st.scrollIntoView({ behavior: "smooth" }); };
    $("#sSave").onclick = async () => {
      try { await api("/api/site", { method: "POST", json: { title: $("#sTitle").value, subtitle: $("#sSub").value } }); msg("#sMsg", "تم الحفظ", true); }
      catch (e) { msg("#sMsg", e.message); }
    };
    $("#pSave").onclick = async () => {
      try { await api("/api/password", { method: "POST", json: { current: $("#pCur").value, next: $("#pNew").value } }); msg("#sMsg", "تم تغيير كلمة المرور", true); $("#pCur").value = $("#pNew").value = ""; }
      catch (e) { msg("#sMsg", e.message); }
    };
    root.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () => openEditor(state.apps.find((x) => x.id == b.dataset.edit)));
    root.querySelectorAll("[data-mv]").forEach((b) => b.onclick = async () => {
      const i = Number(b.dataset.mv), j = i + Number(b.dataset.d);
      if (j < 0 || j >= state.apps.length || state.apps[j].platform === "windows") return;
      [state.apps[i], state.apps[j]] = [state.apps[j], state.apps[i]];
      render();
      try { await api("/api/order", { method: "POST", json: { ids: state.apps.map((x) => x.id) } }); await load(); } catch (e) { alert(e.message); load(); }
    });
    root.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
      const app = state.apps.find((x) => x.id == b.dataset.del);
      if (!confirm("حذف «" + app.name + "» وملفه نهائيًا؟")) return;
      try { await api("/api/apps/" + app.id, { method: "DELETE" }); if (state.editing && state.editing.id == app.id) state.editing = null; load(); } catch (e) { alert(e.message); }
    });
    root.querySelectorAll("[data-copy]").forEach((el) => el.onclick = () => { navigator.clipboard?.writeText(el.dataset.copy); el.style.color = "#86efac"; setTimeout(() => el.style.color = "", 800); });
  }

  function table() {
    const lastMobile = state.apps.filter((x) => x.platform !== "windows").length - 1;
    return `<div style="overflow-x:auto"><table><thead><tr><th>الكود والترتيب</th><th></th><th>الاسم</th><th>الرابط / الكود</th><th class="hide-sm">الحجم</th><th class="hide-sm">التحميلات</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${state.apps.map((x, i) => `<tr>
        <td style="white-space:nowrap">${x.platform !== "windows" ? `<button class="btn small ghost mv" data-mv="${i}" data-d="-1" ${i === 0 ? "disabled" : ""} title="لفوق">▲</button> <b style="display:inline-block;min-width:22px;text-align:center">${esc(x.code)}</b> <button class="btn small ghost mv" data-mv="${i}" data-d="1" ${i === lastMobile ? "disabled" : ""} title="لتحت">▼</button>` : `<span class="tag">${esc(x.code)}</span>`}</td>
        <td>${x.icon ? `<img class="mini-icon" src="${esc(x.icon)}" alt="">` : ""}</td>
        <td><b>${esc(x.name)}</b><br><small style="color:var(--muted)">${esc(x.version)}</small>${x.platform === "windows" ? ' <span class="tag">ويندوز · للكمبيوتر</span>' : ""}</td>
        <td dir="ltr" style="text-align:right"><span class="copy" data-copy="${esc(x.link)}">shtv.us/${esc(x.code)}</span>${x.aftv ? `<br><small>Downloader: ${esc(x.aftv)}</small>` : ""}</td>
        <td class="hide-sm">${x.hasFile ? size(x.size) : x.url ? "رابط خارجي" : '<span style="color:#fca5a5">بدون ملف</span>'}</td>
        <td class="hide-sm">${x.downloads}</td>
        <td><span class="tag ${x.visible ? "on" : ""}">${x.visible ? "ظاهر" : "مخفي"}</span></td>
        <td style="white-space:nowrap"><button class="btn small ghost" data-edit="${x.id}">تعديل</button> <button class="btn small danger" data-del="${x.id}">حذف</button></td>
      </tr>`).join("")}</tbody></table></div>`;
  }

  function editor(a) {
    return `<div class="panel"><h2>${a.new ? "إضافة تطبيق" : "تعديل: " + esc(a.name)}</h2>
      <div class="row">
        <div><label>اسم التطبيق *</label><input id="fName" value="${esc(a.name)}"></div>
        <div><label>الإصدار</label><input id="fVer" value="${esc(a.version)}" placeholder="2.11.0"></div>
        <div><label>التصنيف</label><input id="fCat" value="${esc(a.category)}" placeholder="IPTV / أفلام / أدوات"></div>
      </div>
      <label>الوصف</label><textarea id="fDesc">${esc(a.description)}</textarea>
      <div class="row">
        <div><label>كود الرابط (حروف إنجليزية أو أرقام)</label><input id="fCode" maxlength="32" autocapitalize="none" spellcheck="false" dir="ltr" value="${esc(a.code)}" placeholder="a"><small>الروابط السابقة بتضل شغّالة بعد التعديل</small></div>
        <div><label>كود AFTVnews Downloader (اختياري)</label><input id="fAftv" dir="ltr" inputmode="numeric" value="${esc(a.aftv)}" placeholder="مثل 123456"></div>
      </div>
      <label>رابط Google Play (اختياري — إذا التطبيق موجود على المتجر، يُضاف لرسالة المشاركة)</label><input id="fPlay" dir="ltr" value="${esc(a.play)}" placeholder="https://play.google.com/store/apps/details?id=...">
      <label>رابط خارجي بدل رفع ملف (اختياري — يُستخدم إذا لم يُرفع ملف)</label><input id="fUrl" dir="ltr" value="${esc(a.url)}" placeholder="https://...">
      <div class="check"><input type="checkbox" id="fVis" ${a.visible !== false ? "checked" : ""}><label for="fVis" style="margin:0">ظاهر في الموقع</label></div>
      <div class="row">
        <div><label>ملف التحميل (APK للأندرويد أو EXE لويندوز)</label>${fileBox("fFile", ".apk,.apks,.xapk,.zip,.exe,application/vnd.android.package-archive", a.hasFile ? { text: a.fileName + " — " + size(a.size) } : null)}</div>
        <div><label>أيقونة التطبيق (الشعار)</label>${fileBox("fIcon", "image/png,image/jpeg,image/webp", a.icon ? { img: a.icon, square: true } : null)}</div>
      </div>
      <div class="row">
        <div><label>صورة واجهة التطبيق (سكرين شوت)</label>${fileBox("fShot", "image/png,image/jpeg,image/webp", a.shot ? { img: a.shot } : null)}
        ${a.shot ? '<button class="btn small ghost" id="fRmShot" type="button" style="margin-top:6px">حذف الصورة</button>' : ""}</div>
      </div>
      <label>نص المشاركة — تقدر تستخدم: {name} {downloader} {link} {play}</label>
      <textarea id="fShare" dir="rtl" rows="6">${esc(a.share && a.share.trim() ? a.share : DEFAULT_SHARE)}</textarea>
      <div class="row">
        <div><label>صورة المشاركة (بوستر الإعلان)</label>${fileBox("fPromo", "image/png,image/jpeg,image/webp", a.promo ? { img: a.promo } : null)}
        ${a.promo ? '<button class="btn small ghost" id="fRmPromo" type="button" style="margin-top:6px">حذف الصورة</button>' : ""}</div>
      </div>
      <div class="progress" id="prog" hidden><i></i></div>
      <div class="actions">
        <button class="btn" id="fSave">${a.new ? "إضافة" : "حفظ التعديلات"}</button>
        <button class="btn ghost" id="fCancel">إلغاء</button>
        ${!a.new && a.hasFile ? '<button class="btn ghost" id="fRmFile">حذف ملف التحميل</button>' : ""}
      </div>
      <div class="msg" id="fMsg"></div></div>`;
  }

  const DEFAULT_SHARE = "🚀 حمّل تطبيق {name} الآن بكل سهولة!\n📥 عن طريق Downloader:\n{downloader}\n🌐 رابط مباشر:\n{link}";

  // File picker that shows what is already saved (picture or file name) instead of "no file chosen".
  function fileBox(id, accept, cur) {
    const prev = cur && cur.img ? `<img src="${esc(cur.img)}" class="${cur.square ? "sq" : ""}" alt="">` : `<span class="fico">${id === "fFile" ? "📦" : "🖼️"}</span>`;
    return `<label class="fbox${cur ? " has" : ""}"><input type="file" id="${id}" accept="${accept}">
      <span class="fprev">${prev}</span>
      <span class="ftxt">${cur ? (cur.text ? esc(cur.text) : "محفوظة ✓") : "لا يوجد"}</span>
      <span class="fbtn">${cur ? "تغيير" : "اختيار"}</span></label>`;
  }
  function bindFileBoxes() {
    root.querySelectorAll(".fbox input").forEach((inp) => inp.onchange = () => {
      const f = inp.files[0], box = inp.closest(".fbox"); if (!f) return;
      box.classList.add("has", "new");
      box.querySelector(".ftxt").textContent = f.name + " (جديد — يُحفظ عند الحفظ)";
      if (f.type.startsWith("image/")) box.querySelector(".fprev").innerHTML = `<img src="${URL.createObjectURL(f)}" class="${inp.id === "fIcon" ? "sq" : ""}" alt="">`;
    });
  }

  function bindEditor(a) {
    bindFileBoxes();
    $("#fCancel").onclick = () => closeEditor(false);
    if ($("#fRmPromo")) $("#fRmPromo").onclick = async () => {
      try { await api("/api/apps/" + a.id + "/promo", { method: "DELETE" }); await load(); state.editing = state.apps.find((x) => x.id == a.id) || null; render(); } catch (e) { msg("#fMsg", e.message); }
    };
    if ($("#fRmShot")) $("#fRmShot").onclick = async () => {
      try { await api("/api/apps/" + a.id + "/shot", { method: "DELETE" }); a.shot = ""; await load(); state.editing = state.apps.find((x) => x.id == a.id) || null; render(); } catch (e) { msg("#fMsg", e.message); }
    };
    if ($("#fRmFile")) $("#fRmFile").onclick = async () => {
      if (!confirm("حذف ملف التحميل من هذا التطبيق؟")) return;
      try { await api("/api/apps/" + a.id + "/file", { method: "DELETE" }); closeEditor(true); } catch (e) { msg("#fMsg", e.message); }
    };
    $("#fSave").onclick = async () => {
      const btn = $("#fSave"); btn.disabled = true;
      const body = { name: $("#fName").value, version: $("#fVer").value, category: $("#fCat").value, description: $("#fDesc").value,
        code: $("#fCode").value, share: $("#fShare").value, play: $("#fPlay").value, aftv: $("#fAftv").value, url: $("#fUrl").value, visible: $("#fVis").checked };
      try {
        let id = a.id;
        if (a.new) { const r = await api("/api/apps", { method: "POST", json: body }); id = r.id; a.new = false; a.id = id; }
        else await api("/api/apps/" + id, { method: "PUT", json: body });
        const icon = $("#fIcon").files[0];
        if (icon) { msg("#fMsg", "رفع الأيقونة…", true); const img = await shrink(icon, 256, 256); await api("/api/apps/" + id + "/icon", { method: "PUT", body: img, headers: { "content-type": img.type } }); }
        const promo = $("#fPromo").files[0];
        if (promo) { msg("#fMsg", "رفع صورة المشاركة…", true); const img = await shrink(promo, 1280, 1280, "image/jpeg"); await api("/api/apps/" + id + "/promo", { method: "PUT", body: img, headers: { "content-type": img.type } }); }
        const shot = $("#fShot").files[0];
        if (shot) { msg("#fMsg", "رفع صورة الواجهة…", true); const img = await shrink(shot, 960, 960); await api("/api/apps/" + id + "/shot", { method: "PUT", body: img, headers: { "content-type": img.type } }); }
        const file = $("#fFile").files[0];
        if (file) await uploadFile(id, file);
        closeEditor(true);
      } catch (e) { msg("#fMsg", e.message); btn.disabled = false; }
    };
  }

  // Resize big photos in the browser before upload (smaller, faster site).
  function shrink(file, maxW, maxH, type) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const k = Math.min(1, maxW / img.width, maxH / img.height);
        if (k === 1 && file.size < 400000 && (!type || file.type === type)) return resolve(file);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((b) => resolve(b && (b.size < file.size || type) ? b : file), type || "image/webp", 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });
  }

  async function uploadFile(id, file) {
    const prog = $("#prog"); prog.hidden = false; const bar = prog.querySelector("i");
    const start = await api("/api/apps/" + id + "/upload/start", { method: "POST", json: { fileName: file.name } });
    const q = "key=" + encodeURIComponent(start.key) + "&uploadId=" + encodeURIComponent(start.uploadId);
    const parts = [];
    const total = Math.max(1, Math.ceil(file.size / CHUNK));
    try {
      for (let i = 0; i < total; i++) {
        const blob = file.slice(i * CHUNK, Math.min(file.size, (i + 1) * CHUNK));
        let tries = 0, part;
        while (true) {
          try { part = await api(`/api/apps/${id}/upload/part?${q}&n=${i + 1}`, { method: "POST", body: blob }); break; }
          catch (e) { if (++tries >= 3) throw e; }
        }
        parts.push({ partNumber: part.partNumber, etag: part.etag });
        bar.style.width = Math.round(((i + 1) / total) * 100) + "%";
        msg("#fMsg", `رفع الملف… ${Math.round(((i + 1) / total) * 100)}%`, true);
      }
      await api(`/api/apps/${id}/upload/complete?${q}`, { method: "POST", json: { parts, fileName: file.name, size: file.size } });
    } catch (e) {
      api(`/api/apps/${id}/upload/abort?${q}`, { method: "POST" }).catch(() => {});
      throw e;
    }
  }

  function msg(sel, text, ok) { const el = $(sel); if (el) { el.textContent = text; el.className = "msg " + (ok ? "ok" : "err"); } }

  api("/api/me").then(load).catch(() => showLogin());
})();
