// In shape của bosos/templates/templateRules trong vls2
// Chạy: mongo.exe --quiet --port 7102 vls2 scripts/dev/shape-sets.js
print('BOSO ' + JSON.stringify(db.bosos.findOne()));
print('TPL ' + JSON.stringify(db.templates.findOne({}, { name: 1, lang: 1, kind: 1, placeholdersCount: 1, tenantId: 1 })));
var r = db.templateRules.findOne();
print('RULE keys ' + JSON.stringify(Object.keys(r || {})));
print('RULE ' + JSON.stringify(r, null, 0).slice(0, 400));
