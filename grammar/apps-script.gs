// Grammar Rally 점수 받기 (Google Apps Script)
// 이 스크립트는 "eBook 숙제 점수 (2026 겨울)" 시트에 붙여서 써요.
const TAB = '점수 결과표';

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const d = JSON.parse(e.postData.contents);
    const id = String(d.id || '').slice(0, 60);
    const k = String(d.k || '').replace(/[^0-9a-f]/g, '').slice(0, 16);
    const lv = String(d.lv || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 4);
    const n = Number(d.n), c = Number(d.c), sc = Number(d.sc);
    if (!id || k.length !== 16 || !lv || !(n > 0 && n <= 100) || !(c >= 0 && c <= n) || !(sc >= 0 && sc <= n * 1.5 + 0.01)) {
      return out('bad');
    }
    const sh = SpreadsheetApp.getActive().getSheetByName(TAB);
    const last = sh.getLastRow();
    if (last > 1) {
      const from = Math.max(2, last - 400);
      const ids = sh.getRange(from, 10, last - from + 1, 1).getValues();
      for (let i = 0; i < ids.length; i++) if (ids[i][0] === id) return out('dup');
    }
    const r = last + 1;
    const when = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
    const unit = String(d.ul || '').replace(/^[=+\-@]/, "'$&").slice(0, 60);
    sh.getRange(r, 1, 1, 10).setValues([[when, "'" + k, '', lv, unit, n, c, sc, '', id]]);
    sh.getRange(r, 3).setFormula('=IFERROR(INDEX(\'PIN 번호\'!$B:$B,MATCH(B' + r + ',\'PIN 번호\'!$E:$E,0)),"")');
    sh.getRange(r, 9).setFormula('=IF(F' + r + '=0,"",G' + r + '/F' + r + ')').setNumberFormat('0%');
    return out('ok');
  } catch (err) {
    return out('error');
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function out(s) { return ContentService.createTextOutput(s); }
