# 拾頁｜GitHub Pages 版

手機優先的 PDF 小說閱讀器。GitHub Pages 版可用 Google Drive 在不同裝置接續，網站本身不用後端，也不碰原 PDF。

## GitHub Pages 部署

解壓縮後，將整包檔案（包含 `vendor/`）放到 GitHub Pages 原本的發布資料夾，覆蓋同名檔案。若是新儲存庫，在 Settings → Pages 選 Deploy from a branch、main 和 /(root)（資料若放 docs/ 就選 /docs）。部署後用原網址開啟；未清除網站資料、網址未改的話，原書架和本機進度會保留。不要把私人小說 PDF 或閱讀進度檔提交到儲存庫。

本機測試：在解壓縮後的目錄執行 `python -m http.server 8000`，打開 http://localhost:8000/。不要以檔案方式直接雙擊 index.html。

## 一次性 Google Cloud 設定

1. 在 Google Cloud Console 使用同一個專案，啟用 **Google Drive API** 與 **Google Picker API**。
2. 到 Google Auth Platform 設定 OAuth 同意畫面。若是個人帳號且應用程式維持「測試」，把自己加進測試使用者。
3. 建立 **Web application** 類型的 OAuth Client ID。「Authorized JavaScript origins」填 GitHub Pages 的網站來源，例如 `https://example.github.io`，不要放儲存庫路徑或尾斜線。此版不需要 Client Secret 或 Redirect URI。
4. 建立瀏覽器 API Key，網站限制加入你的 GitHub Pages 網域（例如 `https://example.github.io/*`）及 `https://docs.google.com/*`，API 限制選 Google Picker API。請不要使用沒有限制的金鑰。
5. 拾頁的 **連線設定** 填 OAuth Client ID、Cloud 專案編號（純數字，不是專案 ID）、受限瀏覽器 API Key、原本的私人「拾頁」資料夾連結。設定只保存在目前裝置；也可在自行控制的網站中設定 `drive-config.mjs` 的非機密預設值。保留空的 folderId 可以避免公開資料夾網址。
6. 按「連接 Google」並同意有限的 `drive.file` 檔案權限。第一次如果提示資料夾未授權，按「授權指定資料夾」，用 Google Picker 選中設定裡那一個資料夾。兩台裝置使用同一個 Google 帳號與同一組專案設定。

參考官方資料：[Google OAuth 網頁設定](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)、[Picker 設定](https://developers.google.com/workspace/drive/picker/guides/web-picker)、[Drive 授權範圍](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)。

## 電腦、手機接續

- 電腦照常匯入 PDF。在想停的位置按「儲存進度」，拾頁才會在指定資料夾新增或更新該書的進度。存的是擷取文字和閱讀位置，不會上傳原 PDF。
- 手機開啟拾頁，連到同一個 Google 帳號，從 Google 雲端書架按「接續雲端進度」。不用自己傳檔，也不用再次匯入 PDF。Google 授權過期或重新開頁後可再次按「連接 Google」；存取權杖只在當前頁面的記憶體中使用。
- 套件未預先放入資料夾連結、用戶端秘密或存取權杖。資料夾要保持私人，不必啟用公開分享；若資料夾已有分享對象，拾頁會拒絕寫入。
- 手動同步仍保留本機書架。單本同步的文字資料上限為 24 MiB。掃描版 PDF、直排或多欄文字可能需要先處理。
- 也能匯入上一版製作的本機進度檔；請勿把小說 PDF 或含小說文字的進度檔提交到 GitHub。

PDF.js 及其授權檔位於 vendor/。
