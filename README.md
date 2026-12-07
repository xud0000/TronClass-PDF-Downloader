# TronClass PDF Downloader

在 TronClass 開啟教材預覽後，可以用這個擴充功能下載 PDF、在新分頁開啟原檔，或複製網址。支援 Chrome、Edge 和 Brave。

## 安裝

1. 解壓縮擴充功能的 ZIP，或 clone 這個 repo。
2. 開啟擴充功能管理頁。Chrome 用 `chrome://extensions`、Edge 用 `edge://extensions`、Brave 用 `brave://extensions`。
3. 開啟「開發人員模式」，點「載入未封裝項目」，選擇含有 `manifest.json` 的資料夾。

更新資料夾裡的檔案後，到管理頁按「重新載入」。

## 使用

1. 登入 TronClass，開啟教材的 PDF 預覽。
2. 點工具列上的 TronClass PDF Downloader。
3. 按「下載 PDF」。檔名會用教材名稱，關掉彈出視窗後下載也會繼續。

如果預覽還沒載好，等 PDF 出現後按「重新偵測」。遇到 403 或 404，可用「開啟檔案」確認原始網址是否有效。登入過期就重新登入。

瀏覽器可能讀不到跨網域 iframe 裡的 PDF。能否下載也取決於教材權限，請遵守授課教師的下載規定。

擴充功能在開啟時才讀取目前分頁，設定存在本機。詳見 [隱私權政策](PRIVACY.md)。

## Console 備用方法

在 TronClass 開啟 PDF 預覽後，打開開發者工具的 **Console**，貼上這段程式碼並按 Enter。

```javascript
const iframe = document.querySelector('iframe#pdf-viewer');
const viewerUrl = iframe?.src || location.href;
const pdfUrl = new URL(viewerUrl, location.href)
    .searchParams.get('file');

console.log('PDF URL:', pdfUrl);
window.open(pdfUrl, '_blank');
```

在新分頁開啟 PDF 後，可以用檢視器的下載按鈕存檔。

## 開發

擴充功能使用原生 JavaScript 和 Manifest V3，直接載入就能用。跑測試需要 Node.js 20 以上。

```sh
npm test
```

GitHub Actions 會跑測試並打包 ZIP。發布 GitHub Release 時，工作流程會把 ZIP 附上。上架資料見 [STORE_LISTING.md](STORE_LISTING.md)。

[MIT License](LICENSE)
