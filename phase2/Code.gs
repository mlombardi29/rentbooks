/**
 * Rentbooks Phase 2 backend — Google Apps Script Web App.
 * Deploy steps: see phase2/DEPLOY.md in this repo.
 *
 * No passwords are ever stored. Login is a passwordless "magic link":
 * the user enters their email, gets a one-time link, clicking it proves
 * ownership of the inbox and issues a session token. This avoids storing
 * or transmitting password hashes from a spreadsheet-backed service,
 * which is not a good place to do that safely.
 *
 * Sheets (created automatically on first run if missing):
 *   Users        | email | createdAt | lastLoginAt
 *   MagicLinks   | token | email | createdAt | expiresAt | used
 *   Sessions     | token | email | createdAt | expiresAt
 *   Books        | email | json | updatedAt
 *
 * Set these in Project Settings > Script Properties before deploying:
 *   APP_URL     — the deployed frontend URL, e.g. https://you.github.io/rentbooks/
 *   ADMIN_EMAIL — the email allowed to call adminDigest / adminUsers
 */

var LINK_TTL_MIN = 30;
var SESSION_TTL_DAYS = 30;

function getProp_(key){ return PropertiesService.getScriptProperties().getProperty(key); }

function getSpreadsheet_(){
  // Works whether the script is bound to a Sheet (Extensions > Apps Script) or
  // standalone (script.google.com > New project). getActiveSpreadsheet() only
  // works in the bound case; a standalone script has no active spreadsheet, so
  // it either returns null or throws depending on context — fall through either
  // way to a spreadsheet we create once and remember by ID.
  try{
    var bound = SpreadsheetApp.getActiveSpreadsheet();
    if(bound) return bound;
  }catch(ex){}
  var id = getProp_('SHEET_ID');
  if(id) return SpreadsheetApp.openById(id);
  var created = SpreadsheetApp.create('Rentbooks Data');
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', created.getId());
  return created;
}
function sheet_(name, headers){
  var ss = getSpreadsheet_();
  var sh = ss.getSheetByName(name);
  if(!sh){ sh = ss.insertSheet(name); sh.appendRow(headers); }
  return sh;
}
function usersSheet_(){ return sheet_('Users', ['email','createdAt','lastLoginAt']); }
function linksSheet_(){ return sheet_('MagicLinks', ['token','email','createdAt','expiresAt','used']); }
function sessionsSheet_(){ return sheet_('Sessions', ['token','email','createdAt','expiresAt']); }
function booksSheet_(){ return sheet_('Books', ['email','json','updatedAt']); }

function findRow_(sh, colIndex, value){
  var data = sh.getDataRange().getValues();
  for(var i=1;i<data.length;i++){ if(data[i][colIndex]===value) return i+1; }
  return -1;
}

function newToken_(){
  return Utilities.getUuid().replace(/-/g,'') + Utilities.getUuid().replace(/-/g,'');
}

function json_(obj){
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function err_(msg){ return json_({ok:false, error:msg}); }
function ok_(data){ return json_(Object.assign({ok:true}, data||{})); }

/* ---------------- session helpers ---------------- */
function requireSession_(token){
  if(!token) return null;
  var sh = sessionsSheet_();
  var row = findRow_(sh, 0, token);
  if(row<0) return null;
  var vals = sh.getRange(row,1,1,4).getValues()[0];
  var expiresAt = new Date(vals[3]);
  if(expiresAt.getTime() < Date.now()) return null;
  return vals[1]; // email
}
function requireAdmin_(token){
  var email = requireSession_(token);
  if(!email) return null;
  var admin = getProp_('ADMIN_EMAIL');
  if(!admin || email.toLowerCase()!==admin.toLowerCase()) return null;
  return email;
}

/* ---------------- doGet: magic-link landing ---------------- */
function doGet(e){
  var action = e.parameter.action;
  if(action==='verify'){
    var token = e.parameter.token;
    var sh = linksSheet_();
    var row = findRow_(sh, 0, token);
    var appUrl = getProp_('APP_URL') || '';
    if(row<0) return HtmlService.createHtmlOutput('<p>This link is invalid or already used. Go back to Rentbooks and request a new one.</p>');
    var vals = sh.getRange(row,1,1,5).getValues()[0];
    var email = vals[1], expiresAt = new Date(vals[3]), used = vals[4];
    if(used || expiresAt.getTime() < Date.now()){
      return HtmlService.createHtmlOutput('<p>This link expired or was already used. Go back to Rentbooks and request a new one.</p>');
    }
    sh.getRange(row,5).setValue(true); // mark used

    var uRow = findRow_(usersSheet_(), 0, email);
    var now = new Date();
    if(uRow<0) usersSheet_().appendRow([email, now, now]);
    else usersSheet_().getRange(uRow,3).setValue(now);

    var sessionToken = newToken_();
    var sessionExpires = new Date(Date.now() + SESSION_TTL_DAYS*24*60*60*1000);
    sessionsSheet_().appendRow([sessionToken, email, now, sessionExpires]);

    var dest = appUrl + (appUrl.indexOf('#')>=0?'&':'#') + 'token=' + encodeURIComponent(sessionToken);
    return HtmlService.createHtmlOutput(
      '<meta http-equiv="refresh" content="0;url=' + dest + '">' +
      '<p>Signed in — redirecting to Rentbooks… <a href="' + dest + '">Click here</a> if it doesn\'t happen automatically.</p>'
    );
  }
  return json_({ok:true, service:'rentbooks-api'});
}

/* ---------------- doPost: JSON API ---------------- */
function doPost(e){
  var body;
  try{ body = JSON.parse(e.postData.contents); }catch(ex){ return err_('bad request'); }
  var action = body.action;

  if(action==='requestLink'){
    var email = String(body.email||'').trim().toLowerCase();
    if(!email || email.indexOf('@')<0) return err_('enter a valid email');
    var token = newToken_();
    var now = new Date();
    var expiresAt = new Date(Date.now() + LINK_TTL_MIN*60*1000);
    linksSheet_().appendRow([token, email, now, expiresAt, false]);
    var appScriptUrl = ScriptApp.getService().getUrl();
    var link = appScriptUrl + '?action=verify&token=' + encodeURIComponent(token);
    MailApp.sendEmail({
      to: email,
      subject: 'Your Rentbooks sign-in link',
      htmlBody: '<p>Click below to sign in to Rentbooks. This link expires in ' + LINK_TTL_MIN + ' minutes and works once.</p>' +
                '<p><a href="' + link + '">Sign in to Rentbooks</a></p>' +
                '<p>Didn\'t request this? You can ignore this email.</p>'
    });
    return ok_({sent:true});
  }

  if(action==='getBook'){
    var email1 = requireSession_(body.sessionToken);
    if(!email1) return err_('not signed in');
    var row1 = findRow_(booksSheet_(), 0, email1);
    if(row1<0) return ok_({db:null});
    var raw = booksSheet_().getRange(row1,2).getValue();
    return ok_({db: raw ? JSON.parse(raw) : null});
  }

  if(action==='saveBook'){
    var email2 = requireSession_(body.sessionToken);
    if(!email2) return err_('not signed in');
    var sh2 = booksSheet_();
    var row2 = findRow_(sh2, 0, email2);
    var now2 = new Date();
    var payload = JSON.stringify(body.db||{});
    if(row2<0) sh2.appendRow([email2, payload, now2]);
    else sh2.getRange(row2,2,1,2).setValues([[payload, now2]]);
    return ok_({saved:true});
  }

  if(action==='logout'){
    var sh3 = sessionsSheet_();
    var row3 = findRow_(sh3, 0, body.sessionToken);
    if(row3>0) sh3.deleteRow(row3);
    return ok_({});
  }

  // ---- admin only ----
  if(action==='adminUsers'){
    var admin1 = requireAdmin_(body.sessionToken);
    if(!admin1) return err_('not authorized');
    var uData = usersSheet_().getDataRange().getValues().slice(1);
    var bData = booksSheet_().getDataRange().getValues().slice(1);
    var hasBook = {}; bData.forEach(function(r){ hasBook[r[0]]=r[2]; });
    var users = uData.map(function(r){ return {email:r[0], createdAt:r[1], lastLoginAt:r[2], booksUpdatedAt:hasBook[r[0]]||null}; });
    return ok_({users:users});
  }

  if(action==='adminDigest'){
    var admin2 = requireAdmin_(body.sessionToken);
    if(!admin2) return err_('not authorized');
    var rows = booksSheet_().getDataRange().getValues().slice(1);
    var digest = {}; // "institution|type" -> {count, users:Set-like}
    rows.forEach(function(r){
      var db; try{ db = JSON.parse(r[1]); }catch(ex){ return; }
      (db.accounts||[]).forEach(function(a){
        if(a.validated) return;
        var key = (a.institution||'?') + ' — ' + (a.type||'?');
        if(!digest[key]) digest[key] = {institution:a.institution, type:a.type, count:0, sampleUser:r[0]};
        digest[key].count++;
      });
    });
    return ok_({digest: Object.keys(digest).map(function(k){ return digest[k]; })});
  }

  return err_('unknown action');
}
