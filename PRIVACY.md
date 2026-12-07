# 隱私權政策 / Privacy Policy

最後更新：2026-11-30

TronClass PDF Downloader 不收集、儲存、傳送或販售任何個人資料，也不包含分析、廣告或追蹤程式。擴充功能只在使用者開啟 Popup 時，以 `activeTab` 暫時讀取目前分頁中與 PDF 預覽相關的網址及教材標題；資料僅在本機用於顯示、開啟或下載該教材。

擴充功能不讀取帳號、密碼或 Cookie。下載由 Chromium 的 `downloads` API 執行；瀏覽器會依原網站既有的登入狀態送出下載要求。本擴充功能不會繞過 TronClass 或教材伺服器的存取控制。

使用者的外觀與下載偏好會透過 `chrome.storage.local` 儲存在本機。下載中的暫時狀態會保存在 `chrome.storage.session`，並於瀏覽器工作階段結束時清除。

如有隱私權問題，請透過本專案的 GitHub Issues 聯絡維護者。

---

Last updated: 2026-11-30

TronClass PDF Downloader does not collect, store, transmit, or sell personal data and contains no analytics, advertising, or tracking code. It temporarily reads PDF preview URLs and material titles from the active tab only after the user opens the popup. This information stays on the device and is used solely to display, open, or download the selected material.

The extension does not read usernames, passwords, or cookies. Chromium performs downloads through its `downloads` API using the browser's existing session for the destination host. The extension does not bypass access controls imposed by TronClass or the material server.

Appearance and download preferences are stored locally with `chrome.storage.local`. Temporary in-progress download state uses `chrome.storage.session` and is cleared when the browser session ends.

For privacy questions, contact the maintainer through this project's GitHub Issues.
