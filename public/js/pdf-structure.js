// jsPDF's drawing API writes page content. Link each readable block to the
// PDF structure tree so readers can navigate headings and follow source order.
export function tagScorecard(doc) {
  const api = doc.internal;
  const pages = [];
  const elements = [];
  let rootId;
  doc.__private__.setPdfVersion('1.7');
  doc.setLanguage('en-US');

  api.events.subscribe('putPage', ({ pageNumber }) => {
    api.write('/StructParents ' + (pageNumber - 1));
  });
  api.events.subscribe('postPutResources', () => {
    rootId = api.newObjectDeferred();
    const documentId = api.newObjectDeferred();
    const parentsId = api.newObjectDeferred();
    const ref = (id) => id + ' 0 R';
    const object = (id, dict) => {
      api.newObjectDeferredBegin(id, true);
      api.write('<< ' + dict + ' >>');
      api.write('endobj');
    };
    for (const el of elements) {
      el.id = api.newObjectDeferred();
      const pageId = api.getPageInfo(el.page).objId;
      object(el.id, '/Type /StructElem /S /' + el.role + ' /P ' + ref(documentId)
        + ' /Pg ' + ref(pageId) + ' /K ' + el.mcid + el.replacement);
    }
    const refs = (items) => '[' + items.map((e) => ref(e.id)).join(' ') + ']';
    object(parentsId, '/Nums [' + pages.map((items, i) => i + ' ' + refs(items)).join(' ') + ']');
    object(documentId, '/Type /StructElem /S /Document /P ' + ref(rootId) + ' /K ' + refs(elements));
    object(rootId, '/Type /StructTreeRoot /K ' + ref(documentId) + ' /ParentTree ' + ref(parentsId)
      + ' /ParentTreeNextKey ' + pages.length);
  });
  api.events.subscribe('putCatalog', () => {
    api.write('/MarkInfo << /Marked true >>');
    api.write('/StructTreeRoot ' + rootId + ' 0 R');
  });

  return {
    begin(role, actualText) {
      const page = api.getCurrentPageInfo().pageNumber;
      const items = pages[page - 1] ||= [];
      const element = { role, page, mcid: items.length };
      items.push(element);
      elements.push(element);
      // PDF Unicode strings use UTF-16BE, including surrogate pairs.
      let replacement = '';
      if (actualText) {
        let hex = 'FEFF';
        for (let i = 0; i < actualText.length; i++) hex += actualText.charCodeAt(i).toString(16).padStart(4, '0');
        replacement = ' /ActualText <' + hex + '>';
      }
      element.replacement = replacement;
      if (role === 'Figure') element.replacement += replacement.replace('/ActualText', '/Alt');
      api.write('/' + role + ' << /MCID ' + element.mcid + replacement + ' >> BDC');
    },
    artifact() { api.write('/Artifact BMC'); },
    end() { api.write('EMC'); },
  };
}
