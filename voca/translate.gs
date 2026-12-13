function doPost(e) {
  const words = JSON.parse(e.postData.contents).slice(0, 100);
  const meanings = words.map(w => LanguageApp.translate(String(w).slice(0, 40), 'en', 'ko'));
  return ContentService.createTextOutput(JSON.stringify(meanings))
    .setMimeType(ContentService.MimeType.JSON);
}
