(function () {
  var ID = 'spx-suite-v6';
  var old = document.getElementById(ID);
  if (old) {
    if (window.__sxTm) { clearInterval(window.__sxTm); window.__sxTm = null; }
    if (window.__sxVisCleanup) { window.__sxVisCleanup(); window.__sxVisCleanup = null; }
    if (window.__sxCamStop) { window.__sxCamStop(); }
    old.remove();
    return;
  }

  // Garante viewport mobile mesmo quando injetado no portal desktop da SPX (iOS Safari)
  try {
    var vp = document.querySelector('meta[name="viewport"]');
    if (!vp) {
      vp = document.createElement('meta');
      vp.name = 'viewport';
      document.head && document.head.appendChild(vp);
    }
    if (vp) vp.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no';
  } catch (_) {}

  function ck(n) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  }

  function api(u, opt) {
    opt = opt || {};
    var fullUrl = String(u || '');
    if (fullUrl.indexOf('/') === 0) {
      var orig = window.location.origin;
      if (!orig || orig === 'null' || orig.indexOf('http') !== 0) {
        return Promise.reject(new Error('Abra https://spx.shopee.com.br logado antes de abrir o app.'));
      }
      fullUrl = orig + fullUrl;
    }
    var hdr = {
      'accept': 'application/json,text/plain,*/*',
      'app': 'FMS Portal',
      'x-csrftoken': ck('csrftoken') || ck('CSRF_TOKEN') || ''
    };
    if (opt.body) hdr['content-type'] = 'application/json;charset=UTF-8';
    return fetch(fullUrl, {
      method: opt.method || 'GET',
      credentials: 'include',
      headers: hdr,
      body: opt.body ? JSON.stringify(opt.body) : undefined
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      if (j.retcode !== 0) throw new Error(j.message || ('Error ' + j.retcode));
      return j.data;
    });
  }

  function p2(n) { return n < 10 ? '0' + n : '' + n; }
  function fdt(ts) { if (!ts) return '-'; var d = new Date(ts * 1000); return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function fts(ts) { if (!ts) return '-'; var d = new Date(ts * 1000); return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); }
  function fdd(ts) { if (!ts) return '-'; var d = new Date(ts * 1000); return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear(); }
  function fdy(ts) { if (!ts) return '0'; var d = new Date(ts * 1000); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function ftm(ts) { if (!ts) return '-'; var d = new Date(ts * 1000); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function esc(s) { return String(s == null ? '' : s).split('&').join('&amp;').split('<').join('&lt;').split('>').join('&gt;').split('"').join('&quot;'); }
  function nowS() { var d = new Date(); return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); }
  function relTime(ts) {
    if (!ts) return '';
    var diff = Math.max(0, Math.floor(Date.now() / 1000 - Number(ts)));
    if (diff < 60) return 'agora';
    var mins = Math.floor(diff / 60);
    if (mins < 60) return 'há ' + mins + 'min';
    var hrs = Math.floor(mins / 60), rm = mins % 60;
    if (hrs < 24) return 'há ' + hrs + 'h' + (rm ? ' ' + rm + 'm' : '');
    var days = Math.floor(hrs / 24), rh = hrs % 24;
    return 'há ' + days + 'd' + (rh ? ' ' + rh + 'h' : '');
  }

  // Regras OnHold: traducao PT-BR + regra de tentativas para Return
  var OH_RULES = [
    ['cannot find address', 'Endereco nao encontrado', 3],
    ['disaster', 'Chuva forte / Desastres Naturais', 0],
    ['do not deliver', 'Nao entregar', 1],
    ['incorrect/ missing verification', 'Palavra-chave incorreta ou nao informada', 3],
    ['insufficient time', 'Motorista nao teve tempo de entregar', 0],
    ['insufficient vehicle capacity', 'Nao coube no veiculo', 0],
    ['office closed', 'Comercio Fechado', 3],
    ['parcel damaged', 'Item Danificado', 0],
    ['parcel lost', 'Item Perdido', 0],
    ['recipient change location', 'Mudanca de endereco', 1],
    ['recipient reject', 'Recusado por terceiros', 3],
    ['recipient unavailable', 'Ausente', 3],
    ['buyers change their mind', 'Rejeitado pelo comprador', 1],
    ['risky area', 'Area de risco', 3],
    ['robbery attempt', 'Tentativa de Roubo/Assalto', 0],
    ['theft', 'Roubo/Assalto', 0],
    ['unforeseen circumstances', 'Motorista desistiu da rota', 0],
    ['vehicle breakdown', 'Problemas Mecanicos', 0],
    ['wrongly assigned', 'Fora de Rota', 0]
  ];

  function mapOnHold(raw) {
    var clean = String(raw || '').replace(/^\[[^\]]+\]\s*/, '');
    var low = clean.toLowerCase();
    for (var i = 0; i < OH_RULES.length; i++) {
      if (low.indexOf(OH_RULES[i][0]) >= 0) {
        return { pt: OH_RULES[i][1], req: OH_RULES[i][2], raw: raw };
      }
    }
    return { pt: clean || 'Motivo nao mapeado', req: -1, raw: raw };
  }

  function splitDriverInfo(raw) {
    var s = String(raw || '').trim();
    if (!s || s === '-') return { name: '', id: '' };
    var m1 = s.match(/^(.+?)\s*\[([^\]]+)\]$/);
    if (m1) return { name: m1[1].trim(), id: m1[2].trim() };
    var m2 = s.match(/^\[([^\]]+)\]\s*(.+)$/);
    if (m2) return { id: m2[1].trim(), name: m2[2].trim() };
    return { name: s, id: '' };
  }

  function fmtDurShort(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0));
    if (s < 60) return s + 's';
    var m = Math.floor(s / 60);
    if (m < 60) return m + 'min';
    var h = Math.floor(m / 60), rm = m % 60;
    if (h < 24) return h + 'h' + (rm ? ' ' + (rm < 10 ? '0' + rm : rm) + 'm' : '');
    var d = Math.floor(h / 24), rh = h % 24;
    return d + 'd' + (rh ? ' ' + rh + 'h' : '');
  }

  function analyzeOnHolds(trackList, ehaOrder, recInfo) {
    var items = [];
    var seenKeys = {};
    var atEvents = [];

    function collectAT(arr) {
      (arr || []).forEach(function (n) {
        var msg = String(n.message || '');
        var m = msg.match(/\b(AT[0-9A-Z]{8,})\b/i);
        var atId = n.assignment_task_id || n.task_id || (m ? m[1].toUpperCase() : '');
        if (atId && /^AT[0-9A-Z]{6,}/i.test(atId)) {
          atEvents.push({ ts: n.timestamp || 0, at: atId.toUpperCase() });
        }
        collectAT(n.children);
        collectAT(n.event_children);
      });
    }
    collectAT(trackList);
    atEvents.sort(function (a, b) { return a.ts - b.ts; });

    function findAtForTs(ts) {
      if (!atEvents.length) return '';
      var best = '';
      for (var i = 0; i < atEvents.length; i++) {
        if (atEvents[i].ts <= (ts || 0) + 300) best = atEvents[i].at;
      }
      return best || atEvents[atEvents.length - 1].at;
    }

    function addRec(ts, reason, driver, typeLabel, photos, atOverride, extra) {
      if (!reason) return;
      var lowR = String(reason).toLowerCase();
      if (lowR.indexOf('pickup') >= 0) return;
      var info = mapOnHold(reason);
      var key = String(ts || 0) + '|' + info.pt.toLowerCase();
      if (seenKeys[key]) return;
      seenKeys[key] = true;
      extra = extra || {};
      items.push({
        ts: ts || 0,
        day: fdy(ts),
        date: fdd(ts),
        time: fts(ts),
        driver: driver || '-',
        type: typeLabel || 'Forward',
        at: atOverride || findAtForTs(ts) || '-',
        raw: info.raw,
        pt: info.pt,
        req: info.req,
        photos: photos || [],
        station: extra.station || '',
        phone: extra.phone || '',
        message: extra.message || ''
      });
    }

    if (ehaOrder) {
      (ehaOrder.on_hold_records || []).forEach(function (r) {
        var drv = (r.driver_name || '-') + (r.driver_id ? ' [' + r.driver_id + ']' : '');
        addRec(r.ctime, r.on_hold_reason, drv, 'Forward', r.photo_list, r.assignment_task_id || r.task_id || '', {
          station: r.station_name || '',
          phone: r.driver_phone || r.driver_contact || ''
        });
      });
      (ehaOrder.return_on_hold_records || []).forEach(function (r) {
        var drv = (r.driver_name || '-') + (r.driver_id ? ' [' + r.driver_id + ']' : '');
        addRec(r.ctime, r.on_hold_reason, drv, 'Return', r.photo_list, r.assignment_task_id || r.task_id || '', {
          station: r.station_name || '',
          phone: r.driver_phone || r.driver_contact || ''
        });
      });
    }

    function scanTrack(arr) {
      (arr || []).forEach(function (n) {
        if (n.on_hold_reason) {
          var stNm = String(n.tracking_name || trName(n.status != null ? n.status : n.tracking_status) || '').toLowerCase();
          var locNm = String(n.station_name || '').toLowerCase();
          var msg = String(n.message || '').toLowerCase();
          var isFm = n.status === 129 || stNm.indexOf('pickup') >= 0 || stNm.indexOf('fmhub') >= 0 || stNm.indexOf('fm_') >= 0 || locNm.indexOf('fm hub') === 0 || locNm.indexOf('soc') === 0 || msg.indexOf('pickup') >= 0;
          if (!isFm) {
            var m = String(n.message || '').match(/\b(AT[0-9A-Z]{8,})\b/i);
            var phM = String(n.message || '').match(/Driver contact:\s*([0-9+()\-\s]+)/i);
            addRec(n.timestamp, n.on_hold_reason, n.operator || '-', 'Forward', [], m ? m[1].toUpperCase() : '', {
              station: n.station_name || '',
              phone: phM ? phM[1].trim() : '',
              message: n.message || ''
            });
          }
        }
        scanTrack(n.children);
        scanTrack(n.event_children);
      });
    }
    scanTrack(trackList);

    items.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });

    var allDays = {};
    var byReasonDays = {};
    var canReturn = false;
    var verdict = 'Sem OnHolds de LM registrados';
    var vTone = 'nt';

    items.forEach(function (it) {
      if (it.day && it.day !== '0') allDays[it.day] = true;
      if (it.req === 1) {
        canReturn = true;
        verdict = 'Elegivel para Return (1 tentativa valida: ' + it.pt + ')';
        vTone = 'ok';
      } else if (it.req === 3) {
        if (!byReasonDays[it.pt]) byReasonDays[it.pt] = {};
        byReasonDays[it.pt][it.day] = true;
        var days = Object.keys(byReasonDays[it.pt]).length;
        if (days >= 3 && !canReturn) {
          canReturn = true;
          verdict = 'Elegivel para Return (' + days + ' dias diferentes: ' + it.pt + ')';
          vTone = 'ok';
        }
      }
    });

    if (items.length && !canReturn) {
      var hasZero = items.some(function (x) { return x.req === 0; });
      var max3 = 0;
      Object.keys(byReasonDays).forEach(function (k) {
        var d = Object.keys(byReasonDays[k]).length;
        if (d > max3) max3 = d;
      });
      if (max3 > 0) {
        verdict = 'NAO vira Return ainda: apenas ' + max3 + '/3 tentativas em dias diferentes';
        vTone = 'wn';
      } else if (hasZero) {
        verdict = 'NAO vira Return (motivo nao elegivel para devolucao)';
        vTone = 'er';
      } else {
        verdict = 'Verificar manualmente (' + items.length + ' tentativa(s))';
        vTone = 'wn';
      }
    }

    return {
      items: items,
      totalAttempts: items.length,
      distinctDays: Object.keys(allDays).length,
      canReturn: canReturn,
      verdict: verdict,
      tone: vTone,
      attemptsData: (ehaOrder && ehaOrder.on_hold_attempts_data) || (recInfo && recInfo.on_hold_attempts_data) || null
    };
  }

  // AM: 03:00 ate 06:00 | PM: 10:00 pra cima
  function getVtPeriod(ts) {
    if (!ts) return 'OTHER';
    var d = new Date(ts * 1000);
    var mins = d.getHours() * 60 + d.getMinutes();
    if (mins >= 180 && mins <= 360) return 'AM';
    if (mins >= 600) return 'PM';
    return 'OTHER';
  }

  function rSt(r) {
    var s = r.validation_status;
    if (s === 4) return 'VAL';
    if (s === 3) return 'DEV';
    if (s === 2) return 'PROG';
    if (s === 1 || s === 0) return 'NOT';
    return r.validation_end_time > 0 ? 'VAL' : r.validation_start_time > 0 ? 'PROG' : 'NOT';
  }

  function stInfo(c) {
    if (c === 'VAL') return ['Validated', 'ok'];
    if (c === 'PROG') return ['In Progress', 'pr'];
    if (c === 'DEV') return ['Deviated', 'er'];
    return ['Not Validated', 'wn'];
  }

  function parcelBadge(p, atId, isMissTab) {
    var s = p.validation_status;
    var act = String(p.next_step_action || '').toLowerCase();
    if (act.indexOf('duplic') >= 0 || s === 4) return ['Duplicated', 'wn'];
    if (s === 10 || act.indexOf('missort') >= 0 || act.indexOf('wrong') >= 0 || (p.correct_target_id && atId && p.correct_target_id !== atId)) {
      return ['Sorting Error', 'vt'];
    }
    if (act.indexOf('exception') >= 0 || act.indexOf('eah') >= 0 || act.indexOf('hold') >= 0 || act.indexOf('return') >= 0 || act.indexOf('cancel') >= 0) {
      return ['Exception', 'or'];
    }
    if (s === 5) return ['Missing', 'er'];
    if (s === 1) return ['In AT', 'ok'];
    return isMissTab ? ['Missing', 'er'] : ['In AT', 'ok'];
  }

  // Psicologia das cores para status do pacote:
  // ok = Verde (Entregue / Sucesso)
  // pr = Azul (Em rota / Em andamento / Recebido no Hub)
  // wn = Ambar/Laranja (Devolucao / Pendente / Atencao)
  // er = Vermelho (OnHold / Erro / Perdido / Danificado / Cancelado)
  // vt = Roxo (Mis-sorted / Reversao / Picking)
  function stTone(name) {
    var s = String(name || '').toLowerCase();
    if (s.indexOf('delivered') >= 0 && s.indexOf('fail') < 0) return 'ok';
    if (s.indexOf('on hold') >= 0 || s.indexOf('on_hold') >= 0 || s.indexOf('onhold') >= 0 || s.indexOf('fail') >= 0 || s.indexOf('lost') >= 0 || s.indexOf('damag') >= 0 || s.indexOf('cancel') >= 0 || s.indexOf('dispos') >= 0 || s.indexOf('confisc') >= 0) return 'er';
    if (s.indexOf('return') >= 0 || s.indexOf('liquidat') >= 0 || s.indexOf('pending') >= 0) return 'wn';
    if (s.indexOf('delivering') >= 0 || s.indexOf('assigned') >= 0 || s.indexOf('received') >= 0 || s.indexOf('transport') >= 0 || s.indexOf('pack') >= 0 || s.indexOf('picked') >= 0) return 'pr';
    return 'nt';
  }

  function toneHex(t) {
    if (t === 'ok') return '#059669';
    if (t === 'pr') return '#1D6FE2';
    if (t === 'wn') return '#C25E00';
    if (t === 'er') return '#DC2626';
    if (t === 'vt') return '#6D28D9';
    if (t === 'or') return '#E53E22';
    return '#8C93A0';
  }

  var P = String.fromCharCode(37);
  var svgCam = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';
  var svgHome = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>';
  var svgAudit = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12l2 2 4-4"/><path d="M9 17h6"/></svg>';
  var svgOrder = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><path d="M11 8v6"/><path d="M8 11h6"/></svg>';
  var svgEah = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
  var svgBack = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><polyline points="15 18 9 12 15 6"/></svg>';
  var svgRef = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>';
  var svgCls = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  var svgCopy = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:inline-block;vertical-align:-2px;"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  var svgChev = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#BFBFBF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex-shrink:0;"><polyline points="9 18 15 12 9 6"/></svg>';
  var svgChk = '<svg width="14" height="14" viewBox="0 0 24 24" fill="#059669" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:inline-block;vertical-align:-2px;"><circle cx="12" cy="12" r="10"/><polyline points="8 12 11 15 16 9"/></svg>';
  var svgScan = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8C93A0" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex-shrink:0;"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="8" x2="7" y2="16"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="17" y1="8" x2="17" y2="16"/></svg>';
  var svgUser = '<svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true" style="display:block;"><circle cx="20" cy="20" r="20" fill="#F3F4F6"/><path d="M10 35c1.5-6 5.5-9.5 10-9.5s8.5 3.5 10 9.5" fill="#9CA3AF"/><circle cx="20" cy="17.5" r="6.2" fill="#FFFFFF" stroke="#9CA3AF" stroke-width="1.6"/><path d="M13.5 16c0-4 2.9-7 6.5-7s6.5 3 6.5 7H13.5z" fill="#E53E22"/><path d="M13 15.8h15.5c.8 0 1.3.5 1.3 1s-.5 1-1.3 1H13v-2z" fill="#C83018"/></svg>';
  var svgTileAudit = '<svg width="44" height="44" viewBox="0 0 44 44" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><path d="M10 17L22 7l12 10v16.5a1.5 1.5 0 0 1-1.5 1.5h-21A1.5 1.5 0 0 1 10 33.5V17z" stroke="#2B303A" stroke-width="1.8"/><rect x="16" y="20" width="12" height="10" rx="1.5" stroke="#2B303A" stroke-width="1.6"/><path d="M19 20v-2h6v2" stroke="#2B303A" stroke-width="1.6"/><circle cx="32" cy="32" r="7.5" fill="#FFF2EE" stroke="#E53E22" stroke-width="1.8"/><path d="M28.6 32l2.3 2.3 4.4-4.4" stroke="#E53E22" stroke-width="2"/></svg>';
  var svgTileOrder = '<svg width="44" height="44" viewBox="0 0 44 44" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><rect x="9" y="10" width="21" height="22" rx="2.5" stroke="#2B303A" stroke-width="1.8"/><path d="M15 10v6h9v-6" stroke="#2B303A" stroke-width="1.6"/><line x1="14" y1="22" x2="21" y2="22" stroke="#2B303A" stroke-width="1.8"/><line x1="14" y1="26.5" x2="19" y2="26.5" stroke="#2B303A" stroke-width="1.8"/><circle cx="30" cy="30" r="6.5" fill="#FFF2EE" stroke="#E53E22" stroke-width="1.8"/><line x1="34.8" y1="34.8" x2="38.5" y2="38.5" stroke="#E53E22" stroke-width="2.2"/></svg>';
  var svgTileEah = '<svg width="44" height="44" viewBox="0 0 44 44" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><path d="M9 17.5L22 7l13 10.5v15a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2v-15z" stroke="#2B303A" stroke-width="1.8"/><circle cx="32.5" cy="31.5" r="7.5" fill="#FFF2EE" stroke="#E53E22" stroke-width="1.8"/><line x1="32.5" y1="27.6" x2="32.5" y2="32" stroke="#E53E22" stroke-width="2"/><line x1="32.5" y1="35" x2="32.55" y2="35" stroke="#E53E22" stroke-width="2.2"/></svg>';
  var svgTileParcel = '<svg width="44" height="44" viewBox="0 0 44 44" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><path d="M9 16l13-7 13 7v14l-13 7-13-7V16z" stroke="#2B303A" stroke-width="1.8"/><path d="M9 16l13 7 13-7M22 23v14" stroke="#2B303A" stroke-width="1.6"/><circle cx="33" cy="32" r="7" fill="#FFF2EE" stroke="#E53E22" stroke-width="1.8"/><path d="M30 30v4M33 29v6M36 30v4" stroke="#E53E22" stroke-width="1.7"/></svg>';
  var svgPause = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
  var svgPlay = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><polygon points="6 4 20 12 6 20 6 4"/></svg>';

  var EAH_REASONS = [
    { reason_id: '26', reason_desc: 'Erro operacional (pacote sem necessidade de tratativa)', local_lang: 'Erro operacional (pacote sem necessidade de tratativa)', follow_up_id: 0, follow_up_action: 'Offline Resolve', follow_up_function: 'Offline Resolve' },
    { reason_id: '113', reason_desc: 'Pacote não coube no veículo', local_lang: 'Pacote não coube no veículo', follow_up_id: 0, follow_up_action: 'Offline Resolve', follow_up_function: 'Offline Resolve' },
    { reason_id: '53', reason_desc: 'Avaria de Produto', local_lang: 'Avaria de Produto', follow_up_id: 11, follow_up_action: 'Escalate to HQ', follow_up_function: 'Submit Ticket', mandatory_fields: [1, 2] },
    { reason_id: '55', reason_desc: 'Avaria Liquida', local_lang: 'Avaria Liquida', follow_up_id: 11, follow_up_action: 'Escalate to HQ', follow_up_function: 'Submit Ticket', mandatory_fields: [1, 2] },
    { reason_id: '116', reason_desc: 'Avaria Externa – SOC/LH/XPT/Driver', local_lang: 'Avaria Externa – SOC/LH/XPT/Driver', follow_up_id: 11, follow_up_action: 'Escalate to HQ', follow_up_function: 'Submit Ticket', mandatory_fields: [1, 2] }
  ];

  var css = '#spx-suite-v6{position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;background:#F5F6F8;color:#111827;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;overflow:hidden;overscroll-behavior:none;-webkit-font-smoothing:antialiased;}'
    + '#spx-suite-v6 *{box-sizing:border-box;-webkit-tap-highlight-color:transparent;}'
    + '@keyframes sxFadeUp{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}'
    + '@keyframes sxTileIn{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}'
    + '@keyframes sxDrop{from{opacity:0;transform:translateY(-4px);}to{opacity:1;transform:translateY(0);}}'
    + '@keyframes sxPulse{0'+P+',100'+P+'{opacity:1;transform:scale(1);}50'+P+'{opacity:.45;transform:scale(.82);}}'
    + '@keyframes sxSpin{from{transform:rotate(0deg);}to{transform:rotate(360deg);}}'
    + '@keyframes sxToastIn{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}'
    + '.xh{position:fixed;top:0;left:0;right:0;z-index:10;background:#E03E23;color:#FFFFFF;border-bottom:1px solid #C83018;padding:calc(8px + env(safe-area-inset-top)) 12px 8px;display:flex;align-items:center;justify-content:space-between;gap:8px;}'
    + '.xhl{display:flex;align-items:center;gap:8px;min-width:0;flex:1;}'
    + '.xbrand{background:rgba(255,255,255,.2);color:#FFFFFF;font-size:10px;font-weight:600;padding:2px 6px;border-radius:4px;letter-spacing:.4px;flex-shrink:0;}'
    + '.xt{font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#FFFFFF;line-height:1.25;}'
    + '.xs{font-size:11px;color:rgba(255,255,255,.86);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;font-weight:400;display:flex;align-items:center;gap:5px;}'
    + '.xa{display:flex;gap:5px;flex-shrink:0;align-items:center;}'
    + '.xb{border:1px solid #DCDFE6;background:#FFFFFF;color:#374151;border-radius:6px;padding:7px 12px;min-height:38px;font-size:13px;font-weight:500;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;transition:transform .14s ease,background-color .16s ease,border-color .16s ease,color .16s ease;}'
    + '.xb:active{background:#F3F4F6;transform:scale(.975);}'
    + '.xh .xb{min-height:34px;padding:6px 9px;font-size:12px;background:rgba(255,255,255,.15);border:1px solid rgba(255,255,255,.28);color:#FFFFFF;border-radius:6px;}'
    + '.xh .xb:active{background:rgba(255,255,255,.26);transform:scale(.95);}'
    + '.xbo{background:#E03E23;border-color:#E03E23;color:#FFFFFF;font-weight:600;}.xbo:active{background:#C83018;border-color:#C83018;}'
    + '.xbl{background:#FFF5F2;border-color:#E03E23;color:#D63319;}'
    + '.xtop-bg{position:fixed;top:0;left:0;right:0;height:calc(120px + env(safe-area-inset-top));background:#E03E23;z-index:0;pointer-events:none;display:none;}'
    + '.xbd{height:100'+P+';position:relative;z-index:1;overflow-y:auto;overscroll-behavior:contain;overscroll-behavior-y:contain;padding:calc(60px + env(safe-area-inset-top)) 10px calc(96px + env(safe-area-inset-bottom));-webkit-overflow-scrolling:touch;max-width:680px;margin:0 auto;}'
    + '.xbd.xbd-home{padding:0 0 calc(96px + env(safe-area-inset-bottom)) 0;background:transparent;max-width:680px;margin:0 auto;}'
    + '.xanim-in{animation:sxFadeUp .2s cubic-bezier(.22,1,.36,1);}'
    + '.xhome-hero{background:#E03E23;color:#FFFFFF;padding:calc(14px + env(safe-area-inset-top)) 16px 30px;}'
    + '.xhome-top{display:flex;align-items:center;gap:12px;}'
    + '.xhome-av{width:44px;height:44px;border-radius:50'+P+';overflow:hidden;flex-shrink:0;background:rgba(255,255,255,.94);display:flex;align-items:center;justify-content:center;border:2px solid rgba(255,255,255,.35);}'
    + '.xhome-hi{font-size:16px;font-weight:600;color:#FFFFFF;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
    + '.xhome-sub{font-size:11.5px;color:rgba(255,255,255,.84);margin-top:2px;font-weight:400;}'
    + '.xhome-st{margin-top:12px;font-size:13.5px;font-weight:500;color:#FFFFFF;display:flex;align-items:center;gap:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
    + '.xhome-sheet{background:#FFFFFF;border-radius:16px 16px 0 0;margin-top:-16px;padding:16px 14px 20px;min-height:calc(100vh - 130px);position:relative;}'
    + '.xhome-qbox{margin:0 0 14px;padding-bottom:14px;border-bottom:1px solid #EAECEF;}'
    + '.xhome-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:4px 0 8px;}'
    + '.xhome-tile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:18px 10px;border-radius:8px;border:1px solid #EAECEF;background:#FFFFFF;cursor:pointer;text-align:center;transition:transform .16s cubic-bezier(.22,1,.36,1),background-color .16s ease,border-color .16s ease;animation:sxTileIn .24s cubic-bezier(.22,1,.36,1) both;}'
    + '.xhome-tile:nth-child(2){animation-delay:30ms;}.xhome-tile:nth-child(3){animation-delay:60ms;}'
    + '.xhome-tile:active{transform:scale(.965);background:#F8F9FA;border-color:#DCDFE6;}'
    + '.xhome-tlbl{font-size:13.5px;font-weight:600;color:#111827;line-height:1.25;}'
    + '.xhome-tsub{font-size:11px;color:#6B7280;line-height:1.25;margin-top:2px;font-weight:400;}'
    + '.xlive-dot{width:7px;height:7px;border-radius:50'+P+';background:#4ADE80;display:inline-block;flex-shrink:0;animation:sxPulse 2.2s ease-in-out infinite;}'
    + '.xspin svg{animation:sxSpin .7s linear infinite;}'
    + '.xsec{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:#111827;letter-spacing:-0.01em;}'
    + '.xsec:before{content:"";width:3px;height:12px;background:#E03E23;flex-shrink:0;border-radius:2px;}'
    + '.xc,.xhero,.xhc,.xflt{background:#FFFFFF;border:1px solid #EAECEF;border-radius:6px;padding:12px;margin-bottom:8px;}'
    + '.xflt,.xch{animation:sxDrop .18s cubic-bezier(.22,1,.36,1);}'
    + '.xhc,.xc.tp,.xrow.tp{cursor:pointer;transition:transform .14s ease,background-color .16s ease,border-color .16s ease;}'
    + '.xhc:active,.xc.tp:active{background:#F8F9FA;}.xrow.tp:active{background:#F8F9FA;transform:scale(.994);}'
    + '.xlist{background:#FFFFFF;border:1px solid #EAECEF;border-radius:6px;margin-bottom:8px;overflow:hidden;}'
    + '.xrow{padding:11px 12px;border-bottom:1px solid #EAECEF;background:#FFFFFF;}.xrow:last-child{border-bottom:0;}'
    + '.xsg{display:flex;background:#FFFFFF;border:1px solid #EAECEF;border-radius:6px;margin-bottom:8px;padding:0 4px;}'
    + '.xsgb{flex:1;text-align:center;padding:10px 4px;min-height:40px;font-size:12.5px;font-weight:500;color:#6B7280;cursor:pointer;border-bottom:2px solid transparent;transition:transform .14s ease,color .16s ease,border-color .16s ease;}'
    + '.xsgb:active{transform:scale(.975);}.xsgb.on{color:#E03E23;border-bottom-color:#E03E23;font-weight:600;}'
    + '.xin-row{display:flex;gap:6px;margin-bottom:8px;align-items:center;}'
    + '.xin{width:100'+P+';padding:8px 10px;min-height:38px;border-radius:6px;border:1px solid #DCDFE6;background:#FFFFFF;color:#111827;font-size:16px;outline:none;transition:border-color .16s ease;}'
    + '.xin:focus,.xsel:focus{border-color:#E03E23;}.xin::placeholder{color:#9CA3AF;}'
    + '.xstat{display:grid;border-top:1px solid #EAECEF;padding-top:8px;margin-top:8px;font-variant-numeric:tabular-nums;}'
    + '.xstat4{grid-template-columns:repeat(4,1fr);}.xstat3{grid-template-columns:repeat(3,1fr);}'
    + '.xstat-i{padding:0 8px;border-left:1px solid #EAECEF;}.xstat-i:first-child{padding-left:0;border-left:0;}'
    + '.xkl{font-size:11px;font-weight:400;color:#858C97;line-height:1.3;}'
    + '.xkv{font-size:14.5px;font-weight:600;margin-top:2px;line-height:1.2;color:#111827;font-variant-numeric:tabular-nums;}'
    + '.cok{color:#0F7B45;}.cwn{color:#B45309;}.cpr{color:#1D6FE2;}.cer{color:#D92D20;}.cvt{color:#6D28D9;}.cor{color:#E03E23;}.cmut{color:#9CA3AF;}'
    + '.xrw{display:flex;justify-content:space-between;align-items:center;gap:8px;}'
    + '.xg{font-size:11px;font-weight:500;padding:2px 6px;border-radius:4px;display:inline-block;line-height:1.35;white-space:nowrap;}'
    + '.gam{background:#EFF6FF;color:#1D6FE2;}.gpm{background:#F5F3FF;color:#6D28D9;}'
    + '.gok{background:#ECFDF5;color:#0F7B45;}.gwn{background:#FFFBEB;color:#B45309;}'
    + '.gpr{background:#EFF6FF;color:#1D6FE2;}.ger{background:#FEF2F2;color:#D92D20;}'
    + '.gvt{background:#F5F3FF;color:#6D28D9;}.gor{background:#FFF2EE;color:#E03E23;}.gnt{background:#F3F4F6;color:#525866;}'
    + '.geah-in{background:#F5F3FF;color:#6D28D9;border:1px solid #DDD6FE;}'
    + '.geah-tkt{background:#FFF7ED;color:#C2410C;border:1px solid #FED7AA;}'
    + '.geah-ok{background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;}'
    + '.geah-er{background:#FEF2F2;color:#B91C1C;border:1px solid #FECACA;}'
    + '.xmov-sec{margin-top:10px;padding-top:10px;border-top:1px solid #EAECEF;}'
    + '.xdot{width:7px;height:7px;border-radius:50'+P+';background:#858C97;flex-shrink:0;display:inline-block;}.xdot.tok{background:#0F7B45;}.xdot.tpr{background:#1D6FE2;}.xdot.twn{background:#B45309;}.xdot.ter{background:#D92D20;}.xdot.tor{background:#E03E23;}.xdot.tvt{background:#6D28D9;}'
    + '.xmov-ttl{font-size:13.5px;font-weight:600;color:#111827;line-height:1.3;}'
    + '.xmov-meta{margin-top:7px;display:flex;flex-direction:column;gap:4px;}'
    + '.xmov-line{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:12px;line-height:1.35;}'
    + '.xmov-k{color:#858C97;flex-shrink:0;font-weight:400;}.xmov-v{color:#111827;font-weight:500;text-align:right;word-break:break-word;}'
    + '.xcopy-val{display:inline-flex;align-items:center;gap:4px;cursor:pointer;color:#111827;font-weight:500;}'
    + '.xpath-panel{margin-top:6px;padding:10px;background:#F8F9FA;border:1px solid #EAECEF;border-radius:6px;animation:sxDrop .18s cubic-bezier(.22,1,.36,1);}'
    + '.xpath-lbl{font-size:11px;font-weight:600;color:#6B7280;display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;text-transform:uppercase;letter-spacing:.3px;}'
    + '.xstp{display:flex;flex-direction:column;}'
    + '.xstp-it{display:flex;gap:8px;align-items:stretch;}'
    + '.xstp-rl{width:14px;flex-shrink:0;position:relative;display:flex;justify-content:center;}'
    + '.xstp-ln{position:absolute;top:9px;bottom:-4px;width:1.5px;background:#DCDFE6;}.xstp-it:last-child .xstp-ln{display:none;}'
    + '.xstp-dt{width:7px;height:7px;border-radius:50'+P+';background:#CBD5E1;margin-top:5px;position:relative;z-index:1;}'
    + '.xstp-it.cur .xstp-dt{background:#E03E23;width:10px;height:10px;margin-top:3.5px;border:2px solid #FCDAD3;}'
    + '.xstp-nm{font-size:12px;color:#4B5563;font-weight:400;padding-bottom:7px;line-height:1.35;flex:1;min-width:0;word-break:break-word;display:flex;align-items:center;justify-content:space-between;gap:6px;}.xstp-it:last-child .xstp-nm{padding-bottom:0;}'
    + '.xstp-it.cur .xstp-nm{color:#111827;font-weight:600;}'
    + '.xstp-cur{font-size:10px;font-weight:600;color:#E03E23;background:#FFF2EE;padding:1px 6px;border-radius:4px;flex-shrink:0;}'
    + '.xmt{font-size:12px;color:#6B7280;margin-top:4px;line-height:1.45;font-variant-numeric:tabular-nums;}.xmt b{color:#374151;font-weight:500;}'
    + '.xprog{margin-top:9px;}'
    + '.xprog-in{display:flex;align-items:center;gap:8px;margin-top:7px;}.xprog-in .xbr{flex:1;}'
    + '.xprog-hd{display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:#6B7280;margin-bottom:5px;font-variant-numeric:tabular-nums;font-weight:400;}'
    + '.xprog-val{font-size:11.5px;font-weight:600;color:#111827;font-variant-numeric:tabular-nums;flex-shrink:0;}'
    + '.xbr{height:4px;background:#EAECEF;border-radius:99px;overflow:hidden;}'
    + '.xbr.lg{height:6px;}'
    + '.xbf{height:100'+P+';border-radius:99px;background:#1D6FE2;transition:width .35s cubic-bezier(.22,1,.36,1);}.xbf.dn{background:#0F7B45;}'
    + '.xps{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;margin-bottom:8px;}'
    + '.xp{white-space:nowrap;padding:6px 10px;border-radius:6px;font-size:12px;font-weight:500;background:#FFFFFF;border:1px solid #DCDFE6;color:#525866;cursor:pointer;transition:transform .14s ease,background-color .16s ease,border-color .16s ease,color .16s ease;}'
    + '.xp:active{transform:scale(.975);}.xp.on{background:#FFF5F2;border-color:#E03E23;color:#D63319;font-weight:600;}'
    + '.xcp{background:#FFFFFF;border:1px solid #DCDFE6;border-radius:4px;padding:3px 8px;font-size:11.5px;font-weight:500;color:#374151;cursor:pointer;}.xcp:active{background:#F3F4F6;}'
    + '.xlink{color:#1D6FE2;font-size:12px;font-weight:500;background:transparent;border:0;padding:2px 4px;cursor:pointer;}'
    + '.xbr-id{font-size:14px;font-weight:600;color:#111827;cursor:pointer;display:inline-flex;align-items:center;gap:5px;font-variant-numeric:tabular-nums;}'
    + '.xkv-row{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:8px 0;border-bottom:1px solid #EAECEF;font-size:12.5px;}.xkv-row:last-child{border-bottom:0;padding-bottom:2px;}'
    + '.xkv-k{color:#858C97;flex-shrink:0;font-weight:400;}.xkv-v{color:#111827;font-weight:500;text-align:right;word-break:break-word;}'
    + '.xrad-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 8px;border-bottom:1px solid #EAECEF;cursor:pointer;}.xrad-row:last-child{border-bottom:0;}.xrad-row.on{background:#FFF5F2;}'
    + '.xrad{width:18px;height:18px;border-radius:99px;border:1.5px solid #C4C9D4;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:#FFFFFF;}'
    + '.xrad-row.on .xrad{border-color:#E03E23;}.xrad-row.on .xrad:after{content:"";width:9px;height:9px;border-radius:99px;background:#E03E23;}'
    + '.xtl-row{display:flex;gap:10px;align-items:stretch;}'
    + '.xtl-tm{width:66px;flex-shrink:0;text-align:right;font-variant-numeric:tabular-nums;padding-top:1px;}'
    + '.xtl-rl{width:14px;flex-shrink:0;position:relative;display:flex;justify-content:center;}'
    + '.xtl-ln{position:absolute;top:8px;bottom:-6px;width:1px;background:#EAECEF;}.xtl-row:last-child .xtl-ln{display:none;}'
    + '.xtl-dt{width:7px;height:7px;border-radius:50'+P+';background:#CBD5E1;margin-top:5px;position:relative;z-index:1;}.xtl-dt.cur{background:#E03E23;width:9px;height:9px;margin-top:4px;}'
    + '.xtl-bd{flex:1;min-width:0;padding-bottom:14px;border-bottom:1px solid #EAECEF;margin-bottom:8px;}.xtl-row:last-child .xtl-bd{border-bottom:0;margin-bottom:0;padding-bottom:4px;}'
    + '.xch{margin-top:8px;padding-left:10px;border-left:1px solid #EAECEF;}.xchi{padding:5px 0;border-bottom:1px solid #F3F4F6;font-size:12px;}.xchi:last-child{border-bottom:0;padding-bottom:0;}'
    + '.xcam{position:fixed;inset:0;z-index:2147483647;background:#111111;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:18px;color:#FFFFFF;}'
    + '.xcam video{width:100'+P+';max-width:420px;border-radius:6px;border:1px solid #E03E23;background:#000;}'
    + '.xflt-g{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;}'
    + '.xfl-lbl{font-size:11px;font-weight:500;color:#6B7280;margin-bottom:4px;display:block;}'
    + '.xsel{width:100'+P+';padding:8px 10px;min-height:38px;border-radius:6px;border:1px solid #DCDFE6;background:#FFFFFF;color:#111827;font-size:16px;outline:none;transition:border-color .16s ease;}'
    + '.xts{position:fixed;bottom:24px;left:24px;right:24px;max-width:420px;margin:0 auto;text-align:center;background:#1C2434;color:#FFFFFF;padding:10px 16px;border-radius:6px;font-size:12px;font-weight:500;z-index:2147483647;display:none;}.xts.show{display:block;animation:sxToastIn .18s cubic-bezier(.22,1,.36,1);}'
    + '@media (prefers-reduced-motion:reduce){#spx-suite-v6 *{animation:none!important;transition:none!important;}}';

  var stEl = document.createElement('style');
  stEl.textContent = css;
  var root = document.createElement('div');
  root.id = ID;
  var topBg = document.createElement('div');
  topBg.className = 'xtop-bg';
  var hd = document.createElement('div');
  hd.className = 'xh';
  var bd = document.createElement('div');
  bd.className = 'xbd';
  var ts = document.createElement('div');
  ts.className = 'xts';
  root.appendChild(stEl);
  root.appendChild(topBg);
  root.appendChild(hd);
  root.appendChild(bd);
  root.appendChild(ts);

  try {
    var tms = document.querySelectorAll('meta[name="theme-color"]');
    if (tms.length) {
      for (var ti = 0; ti < tms.length; ti++) tms[ti].content = '#E03E23';
    } else {
      var tm = document.createElement('meta');
      tm.name = 'theme-color';
      tm.content = '#E03E23';
      document.head.appendChild(tm);
    }
  } catch (e) {}

  var S = {
    mod: 'home',
    backStack: [],
    _scroll: {},
    stationId: 0,
    stationCode: '',
    stationName: 'LM Hub',
    userName: '',
    statusMap: null,
    orderMap: null,
    ld: false,
    er: '',
    sync: '',
    _auditSig: '',
    _bgBusy: false,
    focusId: '',
    // Audit Management
    av: 't', per: 'ALL', vq: '', vtFltOpen: false, vtStatus: '', vtStart: '', vtEnd: '', vtAt: '', vtBr: '',
    vtPage: 1, vtCount: 24, vtTotal: 0, vtGo: '',
    rf: 'ALL', rq: '', rFltOpen: false, rBr: '', rCage: '', rOp: '', rRevalOp: '', rRevalCnt: '', rStart: '', rEnd: '',
    rPage: 1, rCount: 24, rTotal: 0, rGo: '',
    pt: 'S', pq: '',
    ts: [], t: null, meta: {}, rs: [], r: null, tv: null, ml: [], mt: 0, sl: [], st: 0,
    aaAtId: '', aaLd: false, aaErr: '', aaList: [], aaDelivTotal: 0, aaAuditValid: 0, aaSync: '',
    // Order Management
    brIn: '', brId: '', brTab: 'flow',
    brInfo: null, brTrack: null, brTrade: null, brEha: null, brMeas: null, brSla: null, brSp: null, brRec: null, brEpooh: null,
    brSens: {}, brSkuNames: {}, brCluster: '', _stationClusterCache: {},
    brRecent: [], brExp: {}, brAllExp: false, brRev: true, brPathOpen: false,
    homeBr: '',
    // EAH
    eahBusy: false,
    eahIn: '',
    eahStep: 'scan',
    eahBr: '',
    eahBasic: null,
    eahOrdInfo: null,
    eahPickTab: 'reason',
    eahReasonQ: '',
    eahSelRid: '',
    eahEo: null,
    eahComment: '',
    eahFiles: [],
    eahUploading: false,
    eahUploadCount: 0,
    eahUploadProg: '',
    eahReqComment: true,
    eahReqAttach: true,
    eahLog: [],
    eahHist: [],
    eahHistTotal: 0,
    eahTab: 'sim',
    // Parcel Sweeper
    psView: 'tasks',
    psLd: false,
    psErr: '',
    psTasks: [],
    psTaskTotal: 0,
    psTaskPage: 1,
    psTask: null,
    psDetail: null,
    psOrders: [],
    psOrdTotal: 0,
    psOrdPage: 1,
    psTab: 'feed',
    psIn: '',
    psBusy: false,
    psCamMode: 'single',
    psSound: true,
    psFeed: [],
    psLast: null
  };

  function toast(m) {
    var t = ts || root.querySelector('.xts');
    if (!t) return;
    t.textContent = m;
    t.classList.remove('show');
    void t.offsetWidth;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 1700);
  }

  function cpTxt(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { toast('Copied!'); });
    } else {
      var ta = document.createElement('textarea');
      ta.value = txt; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove(); toast('Copied!');
    }
  }

  function ensureUserStation() {
    return Promise.all([
      api('/api/admin/basicserver/current_user/current_station_info').catch(function () { return null; }),
      api('/api/admin/basicserver/current_user/station_info').catch(function () { return null; }),
      api('/api/admin/basicserver/current_user/basic_info').catch(function () { return null; })
    ]).then(function (res) {
      var cur = res[0], stInfoRes = res[1], basic = res[2];
      if (cur) {
        if (cur.current_station_id) S.stationId = cur.current_station_id;
        if (cur.current_station_name) S.stationName = cur.current_station_name;
      }
      var stList = (stInfoRes && stInfoRes.station_list) || [];
      if (stList.length) {
        var matched = null;
        for (var i = 0; i < stList.length; i++) {
          if ((S.stationId && Number(stList[i].id) === Number(S.stationId)) || (S.stationName && stList[i].station_name === S.stationName)) {
            matched = stList[i]; break;
          }
        }
        if (!matched) matched = stList[0];
        if (matched && matched.station_code) S.stationCode = matched.station_code;
      }
      if (basic) {
        if (basic.email) S.userEmail = String(basic.email).trim();
        var nm = String(basic.user_name || '').trim();
        if (!nm && basic.email) {
          var prefix = String(basic.email).split('@')[0] || '';
          nm = prefix.split(/[._-]+/).filter(Boolean).map(function (w) {
            return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
          }).join(' ');
        }
        if (nm) S.userName = nm;
      }
      draw({ silent: true });
    });
  }

  function ensureCfg() {
    if (S.statusMap) return Promise.resolve();
    return api('/api/track/admin/config/list').then(function (d) {
      var sm = {}, om = {};
      var ts = d.tracking_status || d.tracking_status_list || {};
      Object.keys(ts).forEach(function (k) { sm[ts[k]] = k; });
      var os = d.order_tracking_status || {};
      Object.keys(os).forEach(function (k) { om[os[k]] = k; });
      S.statusMap = sm; S.orderMap = om;
    }).catch(function () { S.statusMap = {}; S.orderMap = {}; });
  }

  function trName(c) { return (S.statusMap && S.statusMap[c]) || ('Status ' + c); }
  function ordName(c) { return (S.orderMap && S.orderMap[c]) || ('Status ' + c); }

  function getJsQR() {
    if (window.__sxJsQR) return window.__sxJsQR;
    var mod = { exports: {} };
    (function (module, exports) {
/**
 * Minified by jsDelivr using Terser v5.39.0.
 * Original file: /npm/jsqr@1.4.0/dist/jsQR.js
 *
 * Do NOT use SRI with dynamically generated files! More information: https://www.jsdelivr.com/using-sri-with-dynamic-files
 */
!function(o,e){"object"==typeof exports&&"object"==typeof module?module.exports=e():"function"==typeof define&&define.amd?define([],e):"object"==typeof exports?exports.jsQR=e():o.jsQR=e()}("undefined"!=typeof self?self:this,(function(){return function(o){var e={};function r(t){if(e[t])return e[t].exports;var c=e[t]={i:t,l:!1,exports:{}};return o[t].call(c.exports,c,c.exports,r),c.l=!0,c.exports}return r.m=o,r.c=e,r.d=function(o,e,t){r.o(o,e)||Object.defineProperty(o,e,{configurable:!1,enumerable:!0,get:t})},r.n=function(o){var e=o&&o.__esModule?function(){return o.default}:function(){return o};return r.d(e,"a",e),e},r.o=function(o,e){return Object.prototype.hasOwnProperty.call(o,e)},r.p="",r(r.s=3)}([function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=function(){function o(o,e){this.width=e,this.height=o.length/e,this.data=o}return o.createEmpty=function(e,r){return new o(new Uint8ClampedArray(e*r),e)},o.prototype.get=function(o,e){return!(o<0||o>=this.width||e<0||e>=this.height)&&!!this.data[e*this.width+o]},o.prototype.set=function(o,e,r){this.data[e*this.width+o]=r?1:0},o.prototype.setRegion=function(o,e,r,t,c){for(var s=e;s<e+t;s++)for(var a=o;a<o+r;a++)this.set(a,s,!!c)},o}();e.BitMatrix=t},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(2);e.addOrSubtractGF=function(o,e){return o^e};var c=function(){function o(o,e,r){this.primitive=o,this.size=e,this.generatorBase=r,this.expTable=new Array(this.size),this.logTable=new Array(this.size);for(var c=1,s=0;s<this.size;s++)this.expTable[s]=c,(c*=2)>=this.size&&(c=(c^this.primitive)&this.size-1);for(s=0;s<this.size-1;s++)this.logTable[this.expTable[s]]=s;this.zero=new t.default(this,Uint8ClampedArray.from([0])),this.one=new t.default(this,Uint8ClampedArray.from([1]))}return o.prototype.multiply=function(o,e){return 0===o||0===e?0:this.expTable[(this.logTable[o]+this.logTable[e])%(this.size-1)]},o.prototype.inverse=function(o){if(0===o)throw new Error("Can't invert 0");return this.expTable[this.size-this.logTable[o]-1]},o.prototype.buildMonomial=function(o,e){if(o<0)throw new Error("Invalid monomial degree less than 0");if(0===e)return this.zero;var r=new Uint8ClampedArray(o+1);return r[0]=e,new t.default(this,r)},o.prototype.log=function(o){if(0===o)throw new Error("Can't take log(0)");return this.logTable[o]},o.prototype.exp=function(o){return this.expTable[o]},o}();e.default=c},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(1),c=function(){function o(o,e){if(0===e.length)throw new Error("No coefficients.");this.field=o;var r=e.length;if(r>1&&0===e[0]){for(var t=1;t<r&&0===e[t];)t++;if(t===r)this.coefficients=o.zero.coefficients;else{this.coefficients=new Uint8ClampedArray(r-t);for(var c=0;c<this.coefficients.length;c++)this.coefficients[c]=e[t+c]}}else this.coefficients=e}return o.prototype.degree=function(){return this.coefficients.length-1},o.prototype.isZero=function(){return 0===this.coefficients[0]},o.prototype.getCoefficient=function(o){return this.coefficients[this.coefficients.length-1-o]},o.prototype.addOrSubtract=function(e){var r;if(this.isZero())return e;if(e.isZero())return this;var c=this.coefficients,s=e.coefficients;c.length>s.length&&(c=(r=[s,c])[0],s=r[1]);for(var a=new Uint8ClampedArray(s.length),n=s.length-c.length,d=0;d<n;d++)a[d]=s[d];for(d=n;d<s.length;d++)a[d]=t.addOrSubtractGF(c[d-n],s[d]);return new o(this.field,a)},o.prototype.multiply=function(e){if(0===e)return this.field.zero;if(1===e)return this;for(var r=this.coefficients.length,t=new Uint8ClampedArray(r),c=0;c<r;c++)t[c]=this.field.multiply(this.coefficients[c],e);return new o(this.field,t)},o.prototype.multiplyPoly=function(e){if(this.isZero()||e.isZero())return this.field.zero;for(var r=this.coefficients,c=r.length,s=e.coefficients,a=s.length,n=new Uint8ClampedArray(c+a-1),d=0;d<c;d++)for(var l=r[d],i=0;i<a;i++)n[d+i]=t.addOrSubtractGF(n[d+i],this.field.multiply(l,s[i]));return new o(this.field,n)},o.prototype.multiplyByMonomial=function(e,r){if(e<0)throw new Error("Invalid degree less than 0");if(0===r)return this.field.zero;for(var t=this.coefficients.length,c=new Uint8ClampedArray(t+e),s=0;s<t;s++)c[s]=this.field.multiply(this.coefficients[s],r);return new o(this.field,c)},o.prototype.evaluateAt=function(o){var e=0;if(0===o)return this.getCoefficient(0);var r=this.coefficients.length;if(1===o)return this.coefficients.forEach((function(o){e=t.addOrSubtractGF(e,o)})),e;e=this.coefficients[0];for(var c=1;c<r;c++)e=t.addOrSubtractGF(this.field.multiply(o,e),this.coefficients[c]);return e},o}();e.default=c},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(4),c=r(5),s=r(11),a=r(12);function n(o){var e=a.locate(o);if(!e)return null;for(var r=0,t=e;r<t.length;r++){var n=t[r],d=s.extract(o,n),l=c.decode(d.matrix);if(l)return{binaryData:l.bytes,data:l.text,chunks:l.chunks,version:l.version,location:{topRightCorner:d.mappingFunction(n.dimension,0),topLeftCorner:d.mappingFunction(0,0),bottomRightCorner:d.mappingFunction(n.dimension,n.dimension),bottomLeftCorner:d.mappingFunction(0,n.dimension),topRightFinderPattern:n.topRight,topLeftFinderPattern:n.topLeft,bottomLeftFinderPattern:n.bottomLeft,bottomRightAlignmentPattern:n.alignmentPattern}}}return null}var d={inversionAttempts:"attemptBoth"};function l(o,e,r,c){void 0===c&&(c={});var s=d;Object.keys(s||{}).forEach((function(o){s[o]=c[o]||s[o]}));var a="attemptBoth"===s.inversionAttempts||"invertFirst"===s.inversionAttempts,l="onlyInvert"===s.inversionAttempts||"invertFirst"===s.inversionAttempts,i=t.binarize(o,e,r,a),B=i.binarized,k=i.inverted,u=n(l?k:B);return u||"attemptBoth"!==s.inversionAttempts&&"invertFirst"!==s.inversionAttempts||(u=n(l?B:k)),u}l.default=l,e.default=l},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(0);function c(o,e,r){return o<e?e:o>r?r:o}var s=function(){function o(o,e){this.width=o,this.data=new Uint8ClampedArray(o*e)}return o.prototype.get=function(o,e){return this.data[e*this.width+o]},o.prototype.set=function(o,e,r){this.data[e*this.width+o]=r},o}();e.binarize=function(o,e,r,a){if(o.length!==e*r*4)throw new Error("Malformed data passed to binarizer.");for(var n=new s(e,r),d=0;d<e;d++)for(var l=0;l<r;l++){var i=o[4*(l*e+d)+0],B=o[4*(l*e+d)+1],k=o[4*(l*e+d)+2];n.set(d,l,.2126*i+.7152*B+.0722*k)}for(var u=Math.ceil(e/8),C=Math.ceil(r/8),m=new s(u,C),f=0;f<C;f++)for(var w=0;w<u;w++){var P=0,v=1/0,h=0;for(l=0;l<8;l++)for(d=0;d<8;d++){var y=n.get(8*w+d,8*f+l);P+=y,v=Math.min(v,y),h=Math.max(h,y)}var p=P/Math.pow(8,2);if(h-v<=24&&(p=v/2,f>0&&w>0)){var b=(m.get(w,f-1)+2*m.get(w-1,f)+m.get(w-1,f-1))/4;v<b&&(p=b)}m.set(w,f,p)}var g=t.BitMatrix.createEmpty(e,r),x=null;for(a&&(x=t.BitMatrix.createEmpty(e,r)),f=0;f<C;f++)for(w=0;w<u;w++){for(var M=c(w,2,u-3),L=c(f,2,C-3),N=(P=0,-2);N<=2;N++)for(var I=-2;I<=2;I++)P+=m.get(M+N,L+I);var O=P/25;for(N=0;N<8;N++)for(I=0;I<8;I++){d=8*w+N,l=8*f+I;var z=n.get(d,l);g.set(d,l,z<=O),a&&x.set(d,l,!(z<=O))}}return a?{binarized:g,inverted:x}:{binarized:g}}},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(0),c=r(6),s=r(9),a=r(10);function n(o,e){for(var r=o^e,t=0;r;)t++,r&=r-1;return t}function d(o,e){return e<<1|o}var l=[{bits:21522,formatInfo:{errorCorrectionLevel:1,dataMask:0}},{bits:20773,formatInfo:{errorCorrectionLevel:1,dataMask:1}},{bits:24188,formatInfo:{errorCorrectionLevel:1,dataMask:2}},{bits:23371,formatInfo:{errorCorrectionLevel:1,dataMask:3}},{bits:17913,formatInfo:{errorCorrectionLevel:1,dataMask:4}},{bits:16590,formatInfo:{errorCorrectionLevel:1,dataMask:5}},{bits:20375,formatInfo:{errorCorrectionLevel:1,dataMask:6}},{bits:19104,formatInfo:{errorCorrectionLevel:1,dataMask:7}},{bits:30660,formatInfo:{errorCorrectionLevel:0,dataMask:0}},{bits:29427,formatInfo:{errorCorrectionLevel:0,dataMask:1}},{bits:32170,formatInfo:{errorCorrectionLevel:0,dataMask:2}},{bits:30877,formatInfo:{errorCorrectionLevel:0,dataMask:3}},{bits:26159,formatInfo:{errorCorrectionLevel:0,dataMask:4}},{bits:25368,formatInfo:{errorCorrectionLevel:0,dataMask:5}},{bits:27713,formatInfo:{errorCorrectionLevel:0,dataMask:6}},{bits:26998,formatInfo:{errorCorrectionLevel:0,dataMask:7}},{bits:5769,formatInfo:{errorCorrectionLevel:3,dataMask:0}},{bits:5054,formatInfo:{errorCorrectionLevel:3,dataMask:1}},{bits:7399,formatInfo:{errorCorrectionLevel:3,dataMask:2}},{bits:6608,formatInfo:{errorCorrectionLevel:3,dataMask:3}},{bits:1890,formatInfo:{errorCorrectionLevel:3,dataMask:4}},{bits:597,formatInfo:{errorCorrectionLevel:3,dataMask:5}},{bits:3340,formatInfo:{errorCorrectionLevel:3,dataMask:6}},{bits:2107,formatInfo:{errorCorrectionLevel:3,dataMask:7}},{bits:13663,formatInfo:{errorCorrectionLevel:2,dataMask:0}},{bits:12392,formatInfo:{errorCorrectionLevel:2,dataMask:1}},{bits:16177,formatInfo:{errorCorrectionLevel:2,dataMask:2}},{bits:14854,formatInfo:{errorCorrectionLevel:2,dataMask:3}},{bits:9396,formatInfo:{errorCorrectionLevel:2,dataMask:4}},{bits:8579,formatInfo:{errorCorrectionLevel:2,dataMask:5}},{bits:11994,formatInfo:{errorCorrectionLevel:2,dataMask:6}},{bits:11245,formatInfo:{errorCorrectionLevel:2,dataMask:7}}],i=[function(o){return(o.y+o.x)%2==0},function(o){return o.y%2==0},function(o){return o.x%3==0},function(o){return(o.y+o.x)%3==0},function(o){return(Math.floor(o.y/2)+Math.floor(o.x/3))%2==0},function(o){return o.x*o.y%2+o.x*o.y%3==0},function(o){return(o.y*o.x%2+o.y*o.x%3)%2==0},function(o){return((o.y+o.x)%2+o.y*o.x%3)%2==0}];function B(o,e,r){for(var c=i[r.dataMask],s=o.height,a=function(o){var e=17+4*o.versionNumber,r=t.BitMatrix.createEmpty(e,e);r.setRegion(0,0,9,9,!0),r.setRegion(e-8,0,8,9,!0),r.setRegion(0,e-8,9,8,!0);for(var c=0,s=o.alignmentPatternCenters;c<s.length;c++)for(var a=s[c],n=0,d=o.alignmentPatternCenters;n<d.length;n++){var l=d[n];6===a&&6===l||6===a&&l===e-7||a===e-7&&6===l||r.setRegion(a-2,l-2,5,5,!0)}return r.setRegion(6,9,1,e-17,!0),r.setRegion(9,6,e-17,1,!0),o.versionNumber>6&&(r.setRegion(e-11,0,3,6,!0),r.setRegion(0,e-11,6,3,!0)),r}(e),n=[],l=0,B=0,k=!0,u=s-1;u>0;u-=2){6===u&&u--;for(var C=0;C<s;C++)for(var m=k?s-1-C:C,f=0;f<2;f++){var w=u-f;if(!a.get(w,m)){B++;var P=o.get(w,m);c({y:m,x:w})&&(P=!P),l=d(P,l),8===B&&(n.push(l),B=0,l=0)}}k=!k}return n}function k(o){var e=function(o){var e=o.height,r=Math.floor((e-17)/4);if(r<=6)return a.VERSIONS[r-1];for(var t=0,c=5;c>=0;c--)for(var s=e-9;s>=e-11;s--)t=d(o.get(s,c),t);var l=0;for(s=5;s>=0;s--)for(c=e-9;c>=e-11;c--)l=d(o.get(s,c),l);for(var i,B=1/0,k=0,u=a.VERSIONS;k<u.length;k++){var C=u[k];if(C.infoBits===t||C.infoBits===l)return C;var m=n(t,C.infoBits);m<B&&(i=C,B=m),(m=n(l,C.infoBits))<B&&(i=C,B=m)}return B<=3?i:void 0}(o);if(!e)return null;var r=function(o){for(var e=0,r=0;r<=8;r++)6!==r&&(e=d(o.get(r,8),e));for(var t=7;t>=0;t--)6!==t&&(e=d(o.get(8,t),e));var c=o.height,s=0;for(t=c-1;t>=c-7;t--)s=d(o.get(8,t),s);for(r=c-8;r<c;r++)s=d(o.get(r,8),s);for(var a=1/0,i=null,B=0,k=l;B<k.length;B++){var u=k[B],C=u.bits,m=u.formatInfo;if(C===e||C===s)return m;var f=n(e,C);f<a&&(i=m,a=f),e!==s&&(f=n(s,C))<a&&(i=m,a=f)}return a<=3?i:null}(o);if(!r)return null;var t=function(o,e,r){var t=e.errorCorrectionLevels[r],c=[],s=0;if(t.ecBlocks.forEach((function(o){for(var e=0;e<o.numBlocks;e++)c.push({numDataCodewords:o.dataCodewordsPerBlock,codewords:[]}),s+=o.dataCodewordsPerBlock+t.ecCodewordsPerBlock})),o.length<s)return null;o=o.slice(0,s);for(var a=t.ecBlocks[0].dataCodewordsPerBlock,n=0;n<a;n++)for(var d=0,l=c;d<l.length;d++)l[d].codewords.push(o.shift());if(t.ecBlocks.length>1){var i=t.ecBlocks[0].numBlocks,B=t.ecBlocks[1].numBlocks;for(n=0;n<B;n++)c[i+n].codewords.push(o.shift())}for(;o.length>0;)for(var k=0,u=c;k<u.length;k++)u[k].codewords.push(o.shift());return c}(B(o,e,r),e,r.errorCorrectionLevel);if(!t)return null;for(var i=t.reduce((function(o,e){return o+e.numDataCodewords}),0),k=new Uint8ClampedArray(i),u=0,C=0,m=t;C<m.length;C++){var f=m[C],w=s.decode(f.codewords,f.codewords.length-f.numDataCodewords);if(!w)return null;for(var P=0;P<f.numDataCodewords;P++)k[u++]=w[P]}try{return c.decode(k,e.versionNumber)}catch(o){return null}}e.decode=function(o){if(null==o)return null;var e=k(o);if(e)return e;for(var r=0;r<o.width;r++)for(var t=r+1;t<o.height;t++)o.get(r,t)!==o.get(t,r)&&(o.set(r,t,!o.get(r,t)),o.set(t,r,!o.get(t,r)));return k(o)}},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t,c,s=r(7),a=r(8);function n(o,e){for(var r=[],t="",c=[10,12,14][e],s=o.readBits(c);s>=3;){if((l=o.readBits(10))>=1e3)throw new Error("Invalid numeric value above 999");var a=Math.floor(l/100),n=Math.floor(l/10)%10,d=l%10;r.push(48+a,48+n,48+d),t+=a.toString()+n.toString()+d.toString(),s-=3}if(2===s){if((l=o.readBits(7))>=100)throw new Error("Invalid numeric value above 99");a=Math.floor(l/10),n=l%10;r.push(48+a,48+n),t+=a.toString()+n.toString()}else if(1===s){var l;if((l=o.readBits(4))>=10)throw new Error("Invalid numeric value above 9");r.push(48+l),t+=l.toString()}return{bytes:r,text:t}}!function(o){o.Numeric="numeric",o.Alphanumeric="alphanumeric",o.Byte="byte",o.Kanji="kanji",o.ECI="eci"}(t=e.Mode||(e.Mode={})),function(o){o[o.Terminator=0]="Terminator",o[o.Numeric=1]="Numeric",o[o.Alphanumeric=2]="Alphanumeric",o[o.Byte=4]="Byte",o[o.Kanji=8]="Kanji",o[o.ECI=7]="ECI"}(c||(c={}));var d=["0","1","2","3","4","5","6","7","8","9","A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P","Q","R","S","T","U","V","W","X","Y","Z"," ","$","%","*","+","-",".","/",":"];function l(o,e){for(var r=[],t="",c=[9,11,13][e],s=o.readBits(c);s>=2;){var a=o.readBits(11),n=Math.floor(a/45),l=a%45;r.push(d[n].charCodeAt(0),d[l].charCodeAt(0)),t+=d[n]+d[l],s-=2}if(1===s){n=o.readBits(6);r.push(d[n].charCodeAt(0)),t+=d[n]}return{bytes:r,text:t}}function i(o,e){for(var r=[],t="",c=[8,16,16][e],s=o.readBits(c),a=0;a<s;a++){var n=o.readBits(8);r.push(n)}try{t+=decodeURIComponent(r.map((function(o){return"%"+("0"+o.toString(16)).substr(-2)})).join(""))}catch(o){}return{bytes:r,text:t}}function B(o,e){for(var r=[],t="",c=[8,10,12][e],s=o.readBits(c),n=0;n<s;n++){var d=o.readBits(13),l=Math.floor(d/192)<<8|d%192;l+=l<7936?33088:49472,r.push(l>>8,255&l),t+=String.fromCharCode(a.shiftJISTable[l])}return{bytes:r,text:t}}e.decode=function(o,e){for(var r,a,d,k,u=new s.BitStream(o),C=e<=9?0:e<=26?1:2,m={text:"",bytes:[],chunks:[],version:e};u.available()>=4;){var f=u.readBits(4);if(f===c.Terminator)return m;if(f===c.ECI)0===u.readBits(1)?m.chunks.push({type:t.ECI,assignmentNumber:u.readBits(7)}):0===u.readBits(1)?m.chunks.push({type:t.ECI,assignmentNumber:u.readBits(14)}):0===u.readBits(1)?m.chunks.push({type:t.ECI,assignmentNumber:u.readBits(21)}):m.chunks.push({type:t.ECI,assignmentNumber:-1});else if(f===c.Numeric){var w=n(u,C);m.text+=w.text,(r=m.bytes).push.apply(r,w.bytes),m.chunks.push({type:t.Numeric,text:w.text})}else if(f===c.Alphanumeric){var P=l(u,C);m.text+=P.text,(a=m.bytes).push.apply(a,P.bytes),m.chunks.push({type:t.Alphanumeric,text:P.text})}else if(f===c.Byte){var v=i(u,C);m.text+=v.text,(d=m.bytes).push.apply(d,v.bytes),m.chunks.push({type:t.Byte,bytes:v.bytes,text:v.text})}else if(f===c.Kanji){var h=B(u,C);m.text+=h.text,(k=m.bytes).push.apply(k,h.bytes),m.chunks.push({type:t.Kanji,bytes:h.bytes,text:h.text})}}if(0===u.available()||0===u.readBits(u.available()))return m}},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=function(){function o(o){this.byteOffset=0,this.bitOffset=0,this.bytes=o}return o.prototype.readBits=function(o){if(o<1||o>32||o>this.available())throw new Error("Cannot read "+o.toString()+" bits");var e=0;if(this.bitOffset>0){var r=8-this.bitOffset,t=o<r?o:r,c=255>>8-t<<(s=r-t);e=(this.bytes[this.byteOffset]&c)>>s,o-=t,this.bitOffset+=t,8===this.bitOffset&&(this.bitOffset=0,this.byteOffset++)}if(o>0){for(;o>=8;)e=e<<8|255&this.bytes[this.byteOffset],this.byteOffset++,o-=8;if(o>0){var s;c=255>>(s=8-o)<<s;e=e<<o|(this.bytes[this.byteOffset]&c)>>s,this.bitOffset+=o}}return e},o.prototype.available=function(){return 8*(this.bytes.length-this.byteOffset)-this.bitOffset},o}();e.BitStream=t},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0}),e.shiftJISTable={32:32,33:33,34:34,35:35,36:36,37:37,38:38,39:39,40:40,41:41,42:42,43:43,44:44,45:45,46:46,47:47,48:48,49:49,50:50,51:51,52:52,53:53,54:54,55:55,56:56,57:57,58:58,59:59,60:60,61:61,62:62,63:63,64:64,65:65,66:66,67:67,68:68,69:69,70:70,71:71,72:72,73:73,74:74,75:75,76:76,77:77,78:78,79:79,80:80,81:81,82:82,83:83,84:84,85:85,86:86,87:87,88:88,89:89,90:90,91:91,92:165,93:93,94:94,95:95,96:96,97:97,98:98,99:99,100:100,101:101,102:102,103:103,104:104,105:105,106:106,107:107,108:108,109:109,110:110,111:111,112:112,113:113,114:114,115:115,116:116,117:117,118:118,119:119,120:120,121:121,122:122,123:123,124:124,125:125,126:8254,33088:12288,33089:12289,33090:12290,33091:65292,33092:65294,33093:12539,33094:65306,33095:65307,33096:65311,33097:65281,33098:12443,33099:12444,33100:180,33101:65344,33102:168,33103:65342,33104:65507,33105:65343,33106:12541,33107:12542,33108:12445,33109:12446,33110:12291,33111:20189,33112:12293,33113:12294,33114:12295,33115:12540,33116:8213,33117:8208,33118:65295,33119:92,33120:12316,33121:8214,33122:65372,33123:8230,33124:8229,33125:8216,33126:8217,33127:8220,33128:8221,33129:65288,33130:65289,33131:12308,33132:12309,33133:65339,33134:65341,33135:65371,33136:65373,33137:12296,33138:12297,33139:12298,33140:12299,33141:12300,33142:12301,33143:12302,33144:12303,33145:12304,33146:12305,33147:65291,33148:8722,33149:177,33150:215,33152:247,33153:65309,33154:8800,33155:65308,33156:65310,33157:8806,33158:8807,33159:8734,33160:8756,33161:9794,33162:9792,33163:176,33164:8242,33165:8243,33166:8451,33167:65509,33168:65284,33169:162,33170:163,33171:65285,33172:65283,33173:65286,33174:65290,33175:65312,33176:167,33177:9734,33178:9733,33179:9675,33180:9679,33181:9678,33182:9671,33183:9670,33184:9633,33185:9632,33186:9651,33187:9650,33188:9661,33189:9660,33190:8251,33191:12306,33192:8594,33193:8592,33194:8593,33195:8595,33196:12307,33208:8712,33209:8715,33210:8838,33211:8839,33212:8834,33213:8835,33214:8746,33215:8745,33224:8743,33225:8744,33226:172,33227:8658,33228:8660,33229:8704,33230:8707,33242:8736,33243:8869,33244:8978,33245:8706,33246:8711,33247:8801,33248:8786,33249:8810,33250:8811,33251:8730,33252:8765,33253:8733,33254:8757,33255:8747,33256:8748,33264:8491,33265:8240,33266:9839,33267:9837,33268:9834,33269:8224,33270:8225,33271:182,33276:9711,33359:65296,33360:65297,33361:65298,33362:65299,33363:65300,33364:65301,33365:65302,33366:65303,33367:65304,33368:65305,33376:65313,33377:65314,33378:65315,33379:65316,33380:65317,33381:65318,33382:65319,33383:65320,33384:65321,33385:65322,33386:65323,33387:65324,33388:65325,33389:65326,33390:65327,33391:65328,33392:65329,33393:65330,33394:65331,33395:65332,33396:65333,33397:65334,33398:65335,33399:65336,33400:65337,33401:65338,33409:65345,33410:65346,33411:65347,33412:65348,33413:65349,33414:65350,33415:65351,33416:65352,33417:65353,33418:65354,33419:65355,33420:65356,33421:65357,33422:65358,33423:65359,33424:65360,33425:65361,33426:65362,33427:65363,33428:65364,33429:65365,33430:65366,33431:65367,33432:65368,33433:65369,33434:65370,33439:12353,33440:12354,33441:12355,33442:12356,33443:12357,33444:12358,33445:12359,33446:12360,33447:12361,33448:12362,33449:12363,33450:12364,33451:12365,33452:12366,33453:12367,33454:12368,33455:12369,33456:12370,33457:12371,33458:12372,33459:12373,33460:12374,33461:12375,33462:12376,33463:12377,33464:12378,33465:12379,33466:12380,33467:12381,33468:12382,33469:12383,33470:12384,33471:12385,33472:12386,33473:12387,33474:12388,33475:12389,33476:12390,33477:12391,33478:12392,33479:12393,33480:12394,33481:12395,33482:12396,33483:12397,33484:12398,33485:12399,33486:12400,33487:12401,33488:12402,33489:12403,33490:12404,33491:12405,33492:12406,33493:12407,33494:12408,33495:12409,33496:12410,33497:12411,33498:12412,33499:12413,33500:12414,33501:12415,33502:12416,33503:12417,33504:12418,33505:12419,33506:12420,33507:12421,33508:12422,33509:12423,33510:12424,33511:12425,33512:12426,33513:12427,33514:12428,33515:12429,33516:12430,33517:12431,33518:12432,33519:12433,33520:12434,33521:12435,33600:12449,33601:12450,33602:12451,33603:12452,33604:12453,33605:12454,33606:12455,33607:12456,33608:12457,33609:12458,33610:12459,33611:12460,33612:12461,33613:12462,33614:12463,33615:12464,33616:12465,33617:12466,33618:12467,33619:12468,33620:12469,33621:12470,33622:12471,33623:12472,33624:12473,33625:12474,33626:12475,33627:12476,33628:12477,33629:12478,33630:12479,33631:12480,33632:12481,33633:12482,33634:12483,33635:12484,33636:12485,33637:12486,33638:12487,33639:12488,33640:12489,33641:12490,33642:12491,33643:12492,33644:12493,33645:12494,33646:12495,33647:12496,33648:12497,33649:12498,33650:12499,33651:12500,33652:12501,33653:12502,33654:12503,33655:12504,33656:12505,33657:12506,33658:12507,33659:12508,33660:12509,33661:12510,33662:12511,33664:12512,33665:12513,33666:12514,33667:12515,33668:12516,33669:12517,33670:12518,33671:12519,33672:12520,33673:12521,33674:12522,33675:12523,33676:12524,33677:12525,33678:12526,33679:12527,33680:12528,33681:12529,33682:12530,33683:12531,33684:12532,33685:12533,33686:12534,33695:913,33696:914,33697:915,33698:916,33699:917,33700:918,33701:919,33702:920,33703:921,33704:922,33705:923,33706:924,33707:925,33708:926,33709:927,33710:928,33711:929,33712:931,33713:932,33714:933,33715:934,33716:935,33717:936,33718:937,33727:945,33728:946,33729:947,33730:948,33731:949,33732:950,33733:951,33734:952,33735:953,33736:954,33737:955,33738:956,33739:957,33740:958,33741:959,33742:960,33743:961,33744:963,33745:964,33746:965,33747:966,33748:967,33749:968,33750:969,33856:1040,33857:1041,33858:1042,33859:1043,33860:1044,33861:1045,33862:1025,33863:1046,33864:1047,33865:1048,33866:1049,33867:1050,33868:1051,33869:1052,33870:1053,33871:1054,33872:1055,33873:1056,33874:1057,33875:1058,33876:1059,33877:1060,33878:1061,33879:1062,33880:1063,33881:1064,33882:1065,33883:1066,33884:1067,33885:1068,33886:1069,33887:1070,33888:1071,33904:1072,33905:1073,33906:1074,33907:1075,33908:1076,33909:1077,33910:1105,33911:1078,33912:1079,33913:1080,33914:1081,33915:1082,33916:1083,33917:1084,33918:1085,33920:1086,33921:1087,33922:1088,33923:1089,33924:1090,33925:1091,33926:1092,33927:1093,33928:1094,33929:1095,33930:1096,33931:1097,33932:1098,33933:1099,33934:1100,33935:1101,33936:1102,33937:1103,33951:9472,33952:9474,33953:9484,33954:9488,33955:9496,33956:9492,33957:9500,33958:9516,33959:9508,33960:9524,33961:9532,33962:9473,33963:9475,33964:9487,33965:9491,33966:9499,33967:9495,33968:9507,33969:9523,33970:9515,33971:9531,33972:9547,33973:9504,33974:9519,33975:9512,33976:9527,33977:9535,33978:9501,33979:9520,33980:9509,33981:9528,33982:9538,34975:20124,34976:21782,34977:23043,34978:38463,34979:21696,34980:24859,34981:25384,34982:23030,34983:36898,34984:33909,34985:33564,34986:31312,34987:24746,34988:25569,34989:28197,34990:26093,34991:33894,34992:33446,34993:39925,34994:26771,34995:22311,34996:26017,34997:25201,34998:23451,34999:22992,35e3:34427,35001:39156,35002:32098,35003:32190,35004:39822,35005:25110,35006:31903,35007:34999,35008:23433,35009:24245,35010:25353,35011:26263,35012:26696,35013:38343,35014:38797,35015:26447,35016:20197,35017:20234,35018:20301,35019:20381,35020:20553,35021:22258,35022:22839,35023:22996,35024:23041,35025:23561,35026:24799,35027:24847,35028:24944,35029:26131,35030:26885,35031:28858,35032:30031,35033:30064,35034:31227,35035:32173,35036:32239,35037:32963,35038:33806,35039:34915,35040:35586,35041:36949,35042:36986,35043:21307,35044:20117,35045:20133,35046:22495,35047:32946,35048:37057,35049:30959,35050:19968,35051:22769,35052:28322,35053:36920,35054:31282,35055:33576,35056:33419,35057:39983,35058:20801,35059:21360,35060:21693,35061:21729,35062:22240,35063:23035,35064:24341,35065:39154,35066:28139,35067:32996,35068:34093,35136:38498,35137:38512,35138:38560,35139:38907,35140:21515,35141:21491,35142:23431,35143:28879,35144:32701,35145:36802,35146:38632,35147:21359,35148:40284,35149:31418,35150:19985,35151:30867,35152:33276,35153:28198,35154:22040,35155:21764,35156:27421,35157:34074,35158:39995,35159:23013,35160:21417,35161:28006,35162:29916,35163:38287,35164:22082,35165:20113,35166:36939,35167:38642,35168:33615,35169:39180,35170:21473,35171:21942,35172:23344,35173:24433,35174:26144,35175:26355,35176:26628,35177:27704,35178:27891,35179:27945,35180:29787,35181:30408,35182:31310,35183:38964,35184:33521,35185:34907,35186:35424,35187:37613,35188:28082,35189:30123,35190:30410,35191:39365,35192:24742,35193:35585,35194:36234,35195:38322,35196:27022,35197:21421,35198:20870,35200:22290,35201:22576,35202:22852,35203:23476,35204:24310,35205:24616,35206:25513,35207:25588,35208:27839,35209:28436,35210:28814,35211:28948,35212:29017,35213:29141,35214:29503,35215:32257,35216:33398,35217:33489,35218:34199,35219:36960,35220:37467,35221:40219,35222:22633,35223:26044,35224:27738,35225:29989,35226:20985,35227:22830,35228:22885,35229:24448,35230:24540,35231:25276,35232:26106,35233:27178,35234:27431,35235:27572,35236:29579,35237:32705,35238:35158,35239:40236,35240:40206,35241:40644,35242:23713,35243:27798,35244:33659,35245:20740,35246:23627,35247:25014,35248:33222,35249:26742,35250:29281,35251:20057,35252:20474,35253:21368,35254:24681,35255:28201,35256:31311,35257:38899,35258:19979,35259:21270,35260:20206,35261:20309,35262:20285,35263:20385,35264:20339,35265:21152,35266:21487,35267:22025,35268:22799,35269:23233,35270:23478,35271:23521,35272:31185,35273:26247,35274:26524,35275:26550,35276:27468,35277:27827,35278:28779,35279:29634,35280:31117,35281:31166,35282:31292,35283:31623,35284:33457,35285:33499,35286:33540,35287:33655,35288:33775,35289:33747,35290:34662,35291:35506,35292:22057,35293:36008,35294:36838,35295:36942,35296:38686,35297:34442,35298:20420,35299:23784,35300:25105,35301:29273,35302:30011,35303:33253,35304:33469,35305:34558,35306:36032,35307:38597,35308:39187,35309:39381,35310:20171,35311:20250,35312:35299,35313:22238,35314:22602,35315:22730,35316:24315,35317:24555,35318:24618,35319:24724,35320:24674,35321:25040,35322:25106,35323:25296,35324:25913,35392:39745,35393:26214,35394:26800,35395:28023,35396:28784,35397:30028,35398:30342,35399:32117,35400:33445,35401:34809,35402:38283,35403:38542,35404:35997,35405:20977,35406:21182,35407:22806,35408:21683,35409:23475,35410:23830,35411:24936,35412:27010,35413:28079,35414:30861,35415:33995,35416:34903,35417:35442,35418:37799,35419:39608,35420:28012,35421:39336,35422:34521,35423:22435,35424:26623,35425:34510,35426:37390,35427:21123,35428:22151,35429:21508,35430:24275,35431:25313,35432:25785,35433:26684,35434:26680,35435:27579,35436:29554,35437:30906,35438:31339,35439:35226,35440:35282,35441:36203,35442:36611,35443:37101,35444:38307,35445:38548,35446:38761,35447:23398,35448:23731,35449:27005,35450:38989,35451:38990,35452:25499,35453:31520,35454:27179,35456:27263,35457:26806,35458:39949,35459:28511,35460:21106,35461:21917,35462:24688,35463:25324,35464:27963,35465:28167,35466:28369,35467:33883,35468:35088,35469:36676,35470:19988,35471:39993,35472:21494,35473:26907,35474:27194,35475:38788,35476:26666,35477:20828,35478:31427,35479:33970,35480:37340,35481:37772,35482:22107,35483:40232,35484:26658,35485:33541,35486:33841,35487:31909,35488:21e3,35489:33477,35490:29926,35491:20094,35492:20355,35493:20896,35494:23506,35495:21002,35496:21208,35497:21223,35498:24059,35499:21914,35500:22570,35501:23014,35502:23436,35503:23448,35504:23515,35505:24178,35506:24185,35507:24739,35508:24863,35509:24931,35510:25022,35511:25563,35512:25954,35513:26577,35514:26707,35515:26874,35516:27454,35517:27475,35518:27735,35519:28450,35520:28567,35521:28485,35522:29872,35523:29976,35524:30435,35525:30475,35526:31487,35527:31649,35528:31777,35529:32233,35530:32566,35531:32752,35532:32925,35533:33382,35534:33694,35535:35251,35536:35532,35537:36011,35538:36996,35539:37969,35540:38291,35541:38289,35542:38306,35543:38501,35544:38867,35545:39208,35546:33304,35547:20024,35548:21547,35549:23736,35550:24012,35551:29609,35552:30284,35553:30524,35554:23721,35555:32747,35556:36107,35557:38593,35558:38929,35559:38996,35560:39e3,35561:20225,35562:20238,35563:21361,35564:21916,35565:22120,35566:22522,35567:22855,35568:23305,35569:23492,35570:23696,35571:24076,35572:24190,35573:24524,35574:25582,35575:26426,35576:26071,35577:26082,35578:26399,35579:26827,35580:26820,35648:27231,35649:24112,35650:27589,35651:27671,35652:27773,35653:30079,35654:31048,35655:23395,35656:31232,35657:32e3,35658:24509,35659:35215,35660:35352,35661:36020,35662:36215,35663:36556,35664:36637,35665:39138,35666:39438,35667:39740,35668:20096,35669:20605,35670:20736,35671:22931,35672:23452,35673:25135,35674:25216,35675:25836,35676:27450,35677:29344,35678:30097,35679:31047,35680:32681,35681:34811,35682:35516,35683:35696,35684:25516,35685:33738,35686:38816,35687:21513,35688:21507,35689:21931,35690:26708,35691:27224,35692:35440,35693:30759,35694:26485,35695:40653,35696:21364,35697:23458,35698:33050,35699:34384,35700:36870,35701:19992,35702:20037,35703:20167,35704:20241,35705:21450,35706:21560,35707:23470,35708:24339,35709:24613,35710:25937,35712:26429,35713:27714,35714:27762,35715:27875,35716:28792,35717:29699,35718:31350,35719:31406,35720:31496,35721:32026,35722:31998,35723:32102,35724:26087,35725:29275,35726:21435,35727:23621,35728:24040,35729:25298,35730:25312,35731:25369,35732:28192,35733:34394,35734:35377,35735:36317,35736:37624,35737:28417,35738:31142,35739:39770,35740:20136,35741:20139,35742:20140,35743:20379,35744:20384,35745:20689,35746:20807,35747:31478,35748:20849,35749:20982,35750:21332,35751:21281,35752:21375,35753:21483,35754:21932,35755:22659,35756:23777,35757:24375,35758:24394,35759:24623,35760:24656,35761:24685,35762:25375,35763:25945,35764:27211,35765:27841,35766:29378,35767:29421,35768:30703,35769:33016,35770:33029,35771:33288,35772:34126,35773:37111,35774:37857,35775:38911,35776:39255,35777:39514,35778:20208,35779:20957,35780:23597,35781:26241,35782:26989,35783:23616,35784:26354,35785:26997,35786:29577,35787:26704,35788:31873,35789:20677,35790:21220,35791:22343,35792:24062,35793:37670,35794:26020,35795:27427,35796:27453,35797:29748,35798:31105,35799:31165,35800:31563,35801:32202,35802:33465,35803:33740,35804:34943,35805:35167,35806:35641,35807:36817,35808:37329,35809:21535,35810:37504,35811:20061,35812:20534,35813:21477,35814:21306,35815:29399,35816:29590,35817:30697,35818:33510,35819:36527,35820:39366,35821:39368,35822:39378,35823:20855,35824:24858,35825:34398,35826:21936,35827:31354,35828:20598,35829:23507,35830:36935,35831:38533,35832:20018,35833:27355,35834:37351,35835:23633,35836:23624,35904:25496,35905:31391,35906:27795,35907:38772,35908:36705,35909:31402,35910:29066,35911:38536,35912:31874,35913:26647,35914:32368,35915:26705,35916:37740,35917:21234,35918:21531,35919:34219,35920:35347,35921:32676,35922:36557,35923:37089,35924:21350,35925:34952,35926:31041,35927:20418,35928:20670,35929:21009,35930:20804,35931:21843,35932:22317,35933:29674,35934:22411,35935:22865,35936:24418,35937:24452,35938:24693,35939:24950,35940:24935,35941:25001,35942:25522,35943:25658,35944:25964,35945:26223,35946:26690,35947:28179,35948:30054,35949:31293,35950:31995,35951:32076,35952:32153,35953:32331,35954:32619,35955:33550,35956:33610,35957:34509,35958:35336,35959:35427,35960:35686,35961:36605,35962:38938,35963:40335,35964:33464,35965:36814,35966:39912,35968:21127,35969:25119,35970:25731,35971:28608,35972:38553,35973:26689,35974:20625,35975:27424,35976:27770,35977:28500,35978:31348,35979:32080,35980:34880,35981:35363,35982:26376,35983:20214,35984:20537,35985:20518,35986:20581,35987:20860,35988:21048,35989:21091,35990:21927,35991:22287,35992:22533,35993:23244,35994:24314,35995:25010,35996:25080,35997:25331,35998:25458,35999:26908,36e3:27177,36001:29309,36002:29356,36003:29486,36004:30740,36005:30831,36006:32121,36007:30476,36008:32937,36009:35211,36010:35609,36011:36066,36012:36562,36013:36963,36014:37749,36015:38522,36016:38997,36017:39443,36018:40568,36019:20803,36020:21407,36021:21427,36022:24187,36023:24358,36024:28187,36025:28304,36026:29572,36027:29694,36028:32067,36029:33335,36030:35328,36031:35578,36032:38480,36033:20046,36034:20491,36035:21476,36036:21628,36037:22266,36038:22993,36039:23396,36040:24049,36041:24235,36042:24359,36043:25144,36044:25925,36045:26543,36046:28246,36047:29392,36048:31946,36049:34996,36050:32929,36051:32993,36052:33776,36053:34382,36054:35463,36055:36328,36056:37431,36057:38599,36058:39015,36059:40723,36060:20116,36061:20114,36062:20237,36063:21320,36064:21577,36065:21566,36066:23087,36067:24460,36068:24481,36069:24735,36070:26791,36071:27278,36072:29786,36073:30849,36074:35486,36075:35492,36076:35703,36077:37264,36078:20062,36079:39881,36080:20132,36081:20348,36082:20399,36083:20505,36084:20502,36085:20809,36086:20844,36087:21151,36088:21177,36089:21246,36090:21402,36091:21475,36092:21521,36160:21518,36161:21897,36162:22353,36163:22434,36164:22909,36165:23380,36166:23389,36167:23439,36168:24037,36169:24039,36170:24055,36171:24184,36172:24195,36173:24218,36174:24247,36175:24344,36176:24658,36177:24908,36178:25239,36179:25304,36180:25511,36181:25915,36182:26114,36183:26179,36184:26356,36185:26477,36186:26657,36187:26775,36188:27083,36189:27743,36190:27946,36191:28009,36192:28207,36193:28317,36194:30002,36195:30343,36196:30828,36197:31295,36198:31968,36199:32005,36200:32024,36201:32094,36202:32177,36203:32789,36204:32771,36205:32943,36206:32945,36207:33108,36208:33167,36209:33322,36210:33618,36211:34892,36212:34913,36213:35611,36214:36002,36215:36092,36216:37066,36217:37237,36218:37489,36219:30783,36220:37628,36221:38308,36222:38477,36224:38917,36225:39321,36226:39640,36227:40251,36228:21083,36229:21163,36230:21495,36231:21512,36232:22741,36233:25335,36234:28640,36235:35946,36236:36703,36237:40633,36238:20811,36239:21051,36240:21578,36241:22269,36242:31296,36243:37239,36244:40288,36245:40658,36246:29508,36247:28425,36248:33136,36249:29969,36250:24573,36251:24794,36252:39592,36253:29403,36254:36796,36255:27492,36256:38915,36257:20170,36258:22256,36259:22372,36260:22718,36261:23130,36262:24680,36263:25031,36264:26127,36265:26118,36266:26681,36267:26801,36268:28151,36269:30165,36270:32058,36271:33390,36272:39746,36273:20123,36274:20304,36275:21449,36276:21766,36277:23919,36278:24038,36279:24046,36280:26619,36281:27801,36282:29811,36283:30722,36284:35408,36285:37782,36286:35039,36287:22352,36288:24231,36289:25387,36290:20661,36291:20652,36292:20877,36293:26368,36294:21705,36295:22622,36296:22971,36297:23472,36298:24425,36299:25165,36300:25505,36301:26685,36302:27507,36303:28168,36304:28797,36305:37319,36306:29312,36307:30741,36308:30758,36309:31085,36310:25998,36311:32048,36312:33756,36313:35009,36314:36617,36315:38555,36316:21092,36317:22312,36318:26448,36319:32618,36320:36001,36321:20916,36322:22338,36323:38442,36324:22586,36325:27018,36326:32948,36327:21682,36328:23822,36329:22524,36330:30869,36331:40442,36332:20316,36333:21066,36334:21643,36335:25662,36336:26152,36337:26388,36338:26613,36339:31364,36340:31574,36341:32034,36342:37679,36343:26716,36344:39853,36345:31545,36346:21273,36347:20874,36348:21047,36416:23519,36417:25334,36418:25774,36419:25830,36420:26413,36421:27578,36422:34217,36423:38609,36424:30352,36425:39894,36426:25420,36427:37638,36428:39851,36429:30399,36430:26194,36431:19977,36432:20632,36433:21442,36434:23665,36435:24808,36436:25746,36437:25955,36438:26719,36439:29158,36440:29642,36441:29987,36442:31639,36443:32386,36444:34453,36445:35715,36446:36059,36447:37240,36448:39184,36449:26028,36450:26283,36451:27531,36452:20181,36453:20180,36454:20282,36455:20351,36456:21050,36457:21496,36458:21490,36459:21987,36460:22235,36461:22763,36462:22987,36463:22985,36464:23039,36465:23376,36466:23629,36467:24066,36468:24107,36469:24535,36470:24605,36471:25351,36472:25903,36473:23388,36474:26031,36475:26045,36476:26088,36477:26525,36478:27490,36480:27515,36481:27663,36482:29509,36483:31049,36484:31169,36485:31992,36486:32025,36487:32043,36488:32930,36489:33026,36490:33267,36491:35222,36492:35422,36493:35433,36494:35430,36495:35468,36496:35566,36497:36039,36498:36060,36499:38604,36500:39164,36501:27503,36502:20107,36503:20284,36504:20365,36505:20816,36506:23383,36507:23546,36508:24904,36509:25345,36510:26178,36511:27425,36512:28363,36513:27835,36514:29246,36515:29885,36516:30164,36517:30913,36518:31034,36519:32780,36520:32819,36521:33258,36522:33940,36523:36766,36524:27728,36525:40575,36526:24335,36527:35672,36528:40235,36529:31482,36530:36600,36531:23437,36532:38635,36533:19971,36534:21489,36535:22519,36536:22833,36537:23241,36538:23460,36539:24713,36540:28287,36541:28422,36542:30142,36543:36074,36544:23455,36545:34048,36546:31712,36547:20594,36548:26612,36549:33437,36550:23649,36551:34122,36552:32286,36553:33294,36554:20889,36555:23556,36556:25448,36557:36198,36558:26012,36559:29038,36560:31038,36561:32023,36562:32773,36563:35613,36564:36554,36565:36974,36566:34503,36567:37034,36568:20511,36569:21242,36570:23610,36571:26451,36572:28796,36573:29237,36574:37196,36575:37320,36576:37675,36577:33509,36578:23490,36579:24369,36580:24825,36581:20027,36582:21462,36583:23432,36584:25163,36585:26417,36586:27530,36587:29417,36588:29664,36589:31278,36590:33131,36591:36259,36592:37202,36593:39318,36594:20754,36595:21463,36596:21610,36597:23551,36598:25480,36599:27193,36600:32172,36601:38656,36602:22234,36603:21454,36604:21608,36672:23447,36673:23601,36674:24030,36675:20462,36676:24833,36677:25342,36678:27954,36679:31168,36680:31179,36681:32066,36682:32333,36683:32722,36684:33261,36685:33311,36686:33936,36687:34886,36688:35186,36689:35728,36690:36468,36691:36655,36692:36913,36693:37195,36694:37228,36695:38598,36696:37276,36697:20160,36698:20303,36699:20805,36700:21313,36701:24467,36702:25102,36703:26580,36704:27713,36705:28171,36706:29539,36707:32294,36708:37325,36709:37507,36710:21460,36711:22809,36712:23487,36713:28113,36714:31069,36715:32302,36716:31899,36717:22654,36718:29087,36719:20986,36720:34899,36721:36848,36722:20426,36723:23803,36724:26149,36725:30636,36726:31459,36727:33308,36728:39423,36729:20934,36730:24490,36731:26092,36732:26991,36733:27529,36734:28147,36736:28310,36737:28516,36738:30462,36739:32020,36740:24033,36741:36981,36742:37255,36743:38918,36744:20966,36745:21021,36746:25152,36747:26257,36748:26329,36749:28186,36750:24246,36751:32210,36752:32626,36753:26360,36754:34223,36755:34295,36756:35576,36757:21161,36758:21465,36759:22899,36760:24207,36761:24464,36762:24661,36763:37604,36764:38500,36765:20663,36766:20767,36767:21213,36768:21280,36769:21319,36770:21484,36771:21736,36772:21830,36773:21809,36774:22039,36775:22888,36776:22974,36777:23100,36778:23477,36779:23558,36780:23567,36781:23569,36782:23578,36783:24196,36784:24202,36785:24288,36786:24432,36787:25215,36788:25220,36789:25307,36790:25484,36791:25463,36792:26119,36793:26124,36794:26157,36795:26230,36796:26494,36797:26786,36798:27167,36799:27189,36800:27836,36801:28040,36802:28169,36803:28248,36804:28988,36805:28966,36806:29031,36807:30151,36808:30465,36809:30813,36810:30977,36811:31077,36812:31216,36813:31456,36814:31505,36815:31911,36816:32057,36817:32918,36818:33750,36819:33931,36820:34121,36821:34909,36822:35059,36823:35359,36824:35388,36825:35412,36826:35443,36827:35937,36828:36062,36829:37284,36830:37478,36831:37758,36832:37912,36833:38556,36834:38808,36835:19978,36836:19976,36837:19998,36838:20055,36839:20887,36840:21104,36841:22478,36842:22580,36843:22732,36844:23330,36845:24120,36846:24773,36847:25854,36848:26465,36849:26454,36850:27972,36851:29366,36852:30067,36853:31331,36854:33976,36855:35698,36856:37304,36857:37664,36858:22065,36859:22516,36860:39166,36928:25325,36929:26893,36930:27542,36931:29165,36932:32340,36933:32887,36934:33394,36935:35302,36936:39135,36937:34645,36938:36785,36939:23611,36940:20280,36941:20449,36942:20405,36943:21767,36944:23072,36945:23517,36946:23529,36947:24515,36948:24910,36949:25391,36950:26032,36951:26187,36952:26862,36953:27035,36954:28024,36955:28145,36956:30003,36957:30137,36958:30495,36959:31070,36960:31206,36961:32051,36962:33251,36963:33455,36964:34218,36965:35242,36966:35386,36967:36523,36968:36763,36969:36914,36970:37341,36971:38663,36972:20154,36973:20161,36974:20995,36975:22645,36976:22764,36977:23563,36978:29978,36979:23613,36980:33102,36981:35338,36982:36805,36983:38499,36984:38765,36985:31525,36986:35535,36987:38920,36988:37218,36989:22259,36990:21416,36992:36887,36993:21561,36994:22402,36995:24101,36996:25512,36997:27700,36998:28810,36999:30561,37e3:31883,37001:32736,37002:34928,37003:36930,37004:37204,37005:37648,37006:37656,37007:38543,37008:29790,37009:39620,37010:23815,37011:23913,37012:25968,37013:26530,37014:36264,37015:38619,37016:25454,37017:26441,37018:26905,37019:33733,37020:38935,37021:38592,37022:35070,37023:28548,37024:25722,37025:23544,37026:19990,37027:28716,37028:30045,37029:26159,37030:20932,37031:21046,37032:21218,37033:22995,37034:24449,37035:24615,37036:25104,37037:25919,37038:25972,37039:26143,37040:26228,37041:26866,37042:26646,37043:27491,37044:28165,37045:29298,37046:29983,37047:30427,37048:31934,37049:32854,37050:22768,37051:35069,37052:35199,37053:35488,37054:35475,37055:35531,37056:36893,37057:37266,37058:38738,37059:38745,37060:25993,37061:31246,37062:33030,37063:38587,37064:24109,37065:24796,37066:25114,37067:26021,37068:26132,37069:26512,37070:30707,37071:31309,37072:31821,37073:32318,37074:33034,37075:36012,37076:36196,37077:36321,37078:36447,37079:30889,37080:20999,37081:25305,37082:25509,37083:25666,37084:25240,37085:35373,37086:31363,37087:31680,37088:35500,37089:38634,37090:32118,37091:33292,37092:34633,37093:20185,37094:20808,37095:21315,37096:21344,37097:23459,37098:23554,37099:23574,37100:24029,37101:25126,37102:25159,37103:25776,37104:26643,37105:26676,37106:27849,37107:27973,37108:27927,37109:26579,37110:28508,37111:29006,37112:29053,37113:26059,37114:31359,37115:31661,37116:32218,37184:32330,37185:32680,37186:33146,37187:33307,37188:33337,37189:34214,37190:35438,37191:36046,37192:36341,37193:36984,37194:36983,37195:37549,37196:37521,37197:38275,37198:39854,37199:21069,37200:21892,37201:28472,37202:28982,37203:20840,37204:31109,37205:32341,37206:33203,37207:31950,37208:22092,37209:22609,37210:23720,37211:25514,37212:26366,37213:26365,37214:26970,37215:29401,37216:30095,37217:30094,37218:30990,37219:31062,37220:31199,37221:31895,37222:32032,37223:32068,37224:34311,37225:35380,37226:38459,37227:36961,37228:40736,37229:20711,37230:21109,37231:21452,37232:21474,37233:20489,37234:21930,37235:22766,37236:22863,37237:29245,37238:23435,37239:23652,37240:21277,37241:24803,37242:24819,37243:25436,37244:25475,37245:25407,37246:25531,37248:25805,37249:26089,37250:26361,37251:24035,37252:27085,37253:27133,37254:28437,37255:29157,37256:20105,37257:30185,37258:30456,37259:31379,37260:31967,37261:32207,37262:32156,37263:32865,37264:33609,37265:33624,37266:33900,37267:33980,37268:34299,37269:35013,37270:36208,37271:36865,37272:36973,37273:37783,37274:38684,37275:39442,37276:20687,37277:22679,37278:24974,37279:33235,37280:34101,37281:36104,37282:36896,37283:20419,37284:20596,37285:21063,37286:21363,37287:24687,37288:25417,37289:26463,37290:28204,37291:36275,37292:36895,37293:20439,37294:23646,37295:36042,37296:26063,37297:32154,37298:21330,37299:34966,37300:20854,37301:25539,37302:23384,37303:23403,37304:23562,37305:25613,37306:26449,37307:36956,37308:20182,37309:22810,37310:22826,37311:27760,37312:35409,37313:21822,37314:22549,37315:22949,37316:24816,37317:25171,37318:26561,37319:33333,37320:26965,37321:38464,37322:39364,37323:39464,37324:20307,37325:22534,37326:23550,37327:32784,37328:23729,37329:24111,37330:24453,37331:24608,37332:24907,37333:25140,37334:26367,37335:27888,37336:28382,37337:32974,37338:33151,37339:33492,37340:34955,37341:36024,37342:36864,37343:36910,37344:38538,37345:40667,37346:39899,37347:20195,37348:21488,37349:22823,37350:31532,37351:37261,37352:38988,37353:40441,37354:28381,37355:28711,37356:21331,37357:21828,37358:23429,37359:25176,37360:25246,37361:25299,37362:27810,37363:28655,37364:29730,37365:35351,37366:37944,37367:28609,37368:35582,37369:33592,37370:20967,37371:34552,37372:21482,37440:21481,37441:20294,37442:36948,37443:36784,37444:22890,37445:33073,37446:24061,37447:31466,37448:36799,37449:26842,37450:35895,37451:29432,37452:40008,37453:27197,37454:35504,37455:20025,37456:21336,37457:22022,37458:22374,37459:25285,37460:25506,37461:26086,37462:27470,37463:28129,37464:28251,37465:28845,37466:30701,37467:31471,37468:31658,37469:32187,37470:32829,37471:32966,37472:34507,37473:35477,37474:37723,37475:22243,37476:22727,37477:24382,37478:26029,37479:26262,37480:27264,37481:27573,37482:30007,37483:35527,37484:20516,37485:30693,37486:22320,37487:24347,37488:24677,37489:26234,37490:27744,37491:30196,37492:31258,37493:32622,37494:33268,37495:34584,37496:36933,37497:39347,37498:31689,37499:30044,37500:31481,37501:31569,37502:33988,37504:36880,37505:31209,37506:31378,37507:33590,37508:23265,37509:30528,37510:20013,37511:20210,37512:23449,37513:24544,37514:25277,37515:26172,37516:26609,37517:27880,37518:34411,37519:34935,37520:35387,37521:37198,37522:37619,37523:39376,37524:27159,37525:28710,37526:29482,37527:33511,37528:33879,37529:36015,37530:19969,37531:20806,37532:20939,37533:21899,37534:23541,37535:24086,37536:24115,37537:24193,37538:24340,37539:24373,37540:24427,37541:24500,37542:25074,37543:25361,37544:26274,37545:26397,37546:28526,37547:29266,37548:30010,37549:30522,37550:32884,37551:33081,37552:33144,37553:34678,37554:35519,37555:35548,37556:36229,37557:36339,37558:37530,37559:38263,37560:38914,37561:40165,37562:21189,37563:25431,37564:30452,37565:26389,37566:27784,37567:29645,37568:36035,37569:37806,37570:38515,37571:27941,37572:22684,37573:26894,37574:27084,37575:36861,37576:37786,37577:30171,37578:36890,37579:22618,37580:26626,37581:25524,37582:27131,37583:20291,37584:28460,37585:26584,37586:36795,37587:34086,37588:32180,37589:37716,37590:26943,37591:28528,37592:22378,37593:22775,37594:23340,37595:32044,37596:29226,37597:21514,37598:37347,37599:40372,37600:20141,37601:20302,37602:20572,37603:20597,37604:21059,37605:35998,37606:21576,37607:22564,37608:23450,37609:24093,37610:24213,37611:24237,37612:24311,37613:24351,37614:24716,37615:25269,37616:25402,37617:25552,37618:26799,37619:27712,37620:30855,37621:31118,37622:31243,37623:32224,37624:33351,37625:35330,37626:35558,37627:36420,37628:36883,37696:37048,37697:37165,37698:37336,37699:40718,37700:27877,37701:25688,37702:25826,37703:25973,37704:28404,37705:30340,37706:31515,37707:36969,37708:37841,37709:28346,37710:21746,37711:24505,37712:25764,37713:36685,37714:36845,37715:37444,37716:20856,37717:22635,37718:22825,37719:23637,37720:24215,37721:28155,37722:32399,37723:29980,37724:36028,37725:36578,37726:39003,37727:28857,37728:20253,37729:27583,37730:28593,37731:3e4,37732:38651,37733:20814,37734:21520,37735:22581,37736:22615,37737:22956,37738:23648,37739:24466,37740:26007,37741:26460,37742:28193,37743:30331,37744:33759,37745:36077,37746:36884,37747:37117,37748:37709,37749:30757,37750:30778,37751:21162,37752:24230,37753:22303,37754:22900,37755:24594,37756:20498,37757:20826,37758:20908,37760:20941,37761:20992,37762:21776,37763:22612,37764:22616,37765:22871,37766:23445,37767:23798,37768:23947,37769:24764,37770:25237,37771:25645,37772:26481,37773:26691,37774:26812,37775:26847,37776:30423,37777:28120,37778:28271,37779:28059,37780:28783,37781:29128,37782:24403,37783:30168,37784:31095,37785:31561,37786:31572,37787:31570,37788:31958,37789:32113,37790:21040,37791:33891,37792:34153,37793:34276,37794:35342,37795:35588,37796:35910,37797:36367,37798:36867,37799:36879,37800:37913,37801:38518,37802:38957,37803:39472,37804:38360,37805:20685,37806:21205,37807:21516,37808:22530,37809:23566,37810:24999,37811:25758,37812:27934,37813:30643,37814:31461,37815:33012,37816:33796,37817:36947,37818:37509,37819:23776,37820:40199,37821:21311,37822:24471,37823:24499,37824:28060,37825:29305,37826:30563,37827:31167,37828:31716,37829:27602,37830:29420,37831:35501,37832:26627,37833:27233,37834:20984,37835:31361,37836:26932,37837:23626,37838:40182,37839:33515,37840:23493,37841:37193,37842:28702,37843:22136,37844:23663,37845:24775,37846:25958,37847:27788,37848:35930,37849:36929,37850:38931,37851:21585,37852:26311,37853:37389,37854:22856,37855:37027,37856:20869,37857:20045,37858:20970,37859:34201,37860:35598,37861:28760,37862:25466,37863:37707,37864:26978,37865:39348,37866:32260,37867:30071,37868:21335,37869:26976,37870:36575,37871:38627,37872:27741,37873:20108,37874:23612,37875:24336,37876:36841,37877:21250,37878:36049,37879:32905,37880:34425,37881:24319,37882:26085,37883:20083,37884:20837,37952:22914,37953:23615,37954:38894,37955:20219,37956:22922,37957:24525,37958:35469,37959:28641,37960:31152,37961:31074,37962:23527,37963:33905,37964:29483,37965:29105,37966:24180,37967:24565,37968:25467,37969:25754,37970:29123,37971:31896,37972:20035,37973:24316,37974:20043,37975:22492,37976:22178,37977:24745,37978:28611,37979:32013,37980:33021,37981:33075,37982:33215,37983:36786,37984:35223,37985:34468,37986:24052,37987:25226,37988:25773,37989:35207,37990:26487,37991:27874,37992:27966,37993:29750,37994:30772,37995:23110,37996:32629,37997:33453,37998:39340,37999:20467,38e3:24259,38001:25309,38002:25490,38003:25943,38004:26479,38005:30403,38006:29260,38007:32972,38008:32954,38009:36649,38010:37197,38011:20493,38012:22521,38013:23186,38014:26757,38016:26995,38017:29028,38018:29437,38019:36023,38020:22770,38021:36064,38022:38506,38023:36889,38024:34687,38025:31204,38026:30695,38027:33833,38028:20271,38029:21093,38030:21338,38031:25293,38032:26575,38033:27850,38034:30333,38035:31636,38036:31893,38037:33334,38038:34180,38039:36843,38040:26333,38041:28448,38042:29190,38043:32283,38044:33707,38045:39361,38046:40614,38047:20989,38048:31665,38049:30834,38050:31672,38051:32903,38052:31560,38053:27368,38054:24161,38055:32908,38056:30033,38057:30048,38058:20843,38059:37474,38060:28300,38061:30330,38062:37271,38063:39658,38064:20240,38065:32624,38066:25244,38067:31567,38068:38309,38069:40169,38070:22138,38071:22617,38072:34532,38073:38588,38074:20276,38075:21028,38076:21322,38077:21453,38078:21467,38079:24070,38080:25644,38081:26001,38082:26495,38083:27710,38084:27726,38085:29256,38086:29359,38087:29677,38088:30036,38089:32321,38090:33324,38091:34281,38092:36009,38093:31684,38094:37318,38095:29033,38096:38930,38097:39151,38098:25405,38099:26217,38100:30058,38101:30436,38102:30928,38103:34115,38104:34542,38105:21290,38106:21329,38107:21542,38108:22915,38109:24199,38110:24444,38111:24754,38112:25161,38113:25209,38114:25259,38115:26e3,38116:27604,38117:27852,38118:30130,38119:30382,38120:30865,38121:31192,38122:32203,38123:32631,38124:32933,38125:34987,38126:35513,38127:36027,38128:36991,38129:38750,38130:39131,38131:27147,38132:31800,38133:20633,38134:23614,38135:24494,38136:26503,38137:27608,38138:29749,38139:30473,38140:32654,38208:40763,38209:26570,38210:31255,38211:21305,38212:30091,38213:39661,38214:24422,38215:33181,38216:33777,38217:32920,38218:24380,38219:24517,38220:30050,38221:31558,38222:36924,38223:26727,38224:23019,38225:23195,38226:32016,38227:30334,38228:35628,38229:20469,38230:24426,38231:27161,38232:27703,38233:28418,38234:29922,38235:31080,38236:34920,38237:35413,38238:35961,38239:24287,38240:25551,38241:30149,38242:31186,38243:33495,38244:37672,38245:37618,38246:33948,38247:34541,38248:39981,38249:21697,38250:24428,38251:25996,38252:27996,38253:28693,38254:36007,38255:36051,38256:38971,38257:25935,38258:29942,38259:19981,38260:20184,38261:22496,38262:22827,38263:23142,38264:23500,38265:20904,38266:24067,38267:24220,38268:24598,38269:25206,38270:25975,38272:26023,38273:26222,38274:28014,38275:29238,38276:31526,38277:33104,38278:33178,38279:33433,38280:35676,38281:36e3,38282:36070,38283:36212,38284:38428,38285:38468,38286:20398,38287:25771,38288:27494,38289:33310,38290:33889,38291:34154,38292:37096,38293:23553,38294:26963,38295:39080,38296:33914,38297:34135,38298:20239,38299:21103,38300:24489,38301:24133,38302:26381,38303:31119,38304:33145,38305:35079,38306:35206,38307:28149,38308:24343,38309:25173,38310:27832,38311:20175,38312:29289,38313:39826,38314:20998,38315:21563,38316:22132,38317:22707,38318:24996,38319:25198,38320:28954,38321:22894,38322:31881,38323:31966,38324:32027,38325:38640,38326:25991,38327:32862,38328:19993,38329:20341,38330:20853,38331:22592,38332:24163,38333:24179,38334:24330,38335:26564,38336:20006,38337:34109,38338:38281,38339:38491,38340:31859,38341:38913,38342:20731,38343:22721,38344:30294,38345:30887,38346:21029,38347:30629,38348:34065,38349:31622,38350:20559,38351:22793,38352:29255,38353:31687,38354:32232,38355:36794,38356:36820,38357:36941,38358:20415,38359:21193,38360:23081,38361:24321,38362:38829,38363:20445,38364:33303,38365:37610,38366:22275,38367:25429,38368:27497,38369:29995,38370:35036,38371:36628,38372:31298,38373:21215,38374:22675,38375:24917,38376:25098,38377:26286,38378:27597,38379:31807,38380:33769,38381:20515,38382:20472,38383:21253,38384:21574,38385:22577,38386:22857,38387:23453,38388:23792,38389:23791,38390:23849,38391:24214,38392:25265,38393:25447,38394:25918,38395:26041,38396:26379,38464:27861,38465:27873,38466:28921,38467:30770,38468:32299,38469:32990,38470:33459,38471:33804,38472:34028,38473:34562,38474:35090,38475:35370,38476:35914,38477:37030,38478:37586,38479:39165,38480:40179,38481:40300,38482:20047,38483:20129,38484:20621,38485:21078,38486:22346,38487:22952,38488:24125,38489:24536,38490:24537,38491:25151,38492:26292,38493:26395,38494:26576,38495:26834,38496:20882,38497:32033,38498:32938,38499:33192,38500:35584,38501:35980,38502:36031,38503:37502,38504:38450,38505:21536,38506:38956,38507:21271,38508:20693,38509:21340,38510:22696,38511:25778,38512:26420,38513:29287,38514:30566,38515:31302,38516:37350,38517:21187,38518:27809,38519:27526,38520:22528,38521:24140,38522:22868,38523:26412,38524:32763,38525:20961,38526:30406,38528:25705,38529:30952,38530:39764,38531:40635,38532:22475,38533:22969,38534:26151,38535:26522,38536:27598,38537:21737,38538:27097,38539:24149,38540:33180,38541:26517,38542:39850,38543:26622,38544:40018,38545:26717,38546:20134,38547:20451,38548:21448,38549:25273,38550:26411,38551:27819,38552:36804,38553:20397,38554:32365,38555:40639,38556:19975,38557:24930,38558:28288,38559:28459,38560:34067,38561:21619,38562:26410,38563:39749,38564:24051,38565:31637,38566:23724,38567:23494,38568:34588,38569:28234,38570:34001,38571:31252,38572:33032,38573:22937,38574:31885,38575:27665,38576:30496,38577:21209,38578:22818,38579:28961,38580:29279,38581:30683,38582:38695,38583:40289,38584:26891,38585:23167,38586:23064,38587:20901,38588:21517,38589:21629,38590:26126,38591:30431,38592:36855,38593:37528,38594:40180,38595:23018,38596:29277,38597:28357,38598:20813,38599:26825,38600:32191,38601:32236,38602:38754,38603:40634,38604:25720,38605:27169,38606:33538,38607:22916,38608:23391,38609:27611,38610:29467,38611:30450,38612:32178,38613:32791,38614:33945,38615:20786,38616:26408,38617:40665,38618:30446,38619:26466,38620:21247,38621:39173,38622:23588,38623:25147,38624:31870,38625:36016,38626:21839,38627:24758,38628:32011,38629:38272,38630:21249,38631:20063,38632:20918,38633:22812,38634:29242,38635:32822,38636:37326,38637:24357,38638:30690,38639:21380,38640:24441,38641:32004,38642:34220,38643:35379,38644:36493,38645:38742,38646:26611,38647:34222,38648:37971,38649:24841,38650:24840,38651:27833,38652:30290,38720:35565,38721:36664,38722:21807,38723:20305,38724:20778,38725:21191,38726:21451,38727:23461,38728:24189,38729:24736,38730:24962,38731:25558,38732:26377,38733:26586,38734:28263,38735:28044,38736:29494,38737:29495,38738:30001,38739:31056,38740:35029,38741:35480,38742:36938,38743:37009,38744:37109,38745:38596,38746:34701,38747:22805,38748:20104,38749:20313,38750:19982,38751:35465,38752:36671,38753:38928,38754:20653,38755:24188,38756:22934,38757:23481,38758:24248,38759:25562,38760:25594,38761:25793,38762:26332,38763:26954,38764:27096,38765:27915,38766:28342,38767:29076,38768:29992,38769:31407,38770:32650,38771:32768,38772:33865,38773:33993,38774:35201,38775:35617,38776:36362,38777:36965,38778:38525,38779:39178,38780:24958,38781:25233,38782:27442,38784:27779,38785:28020,38786:32716,38787:32764,38788:28096,38789:32645,38790:34746,38791:35064,38792:26469,38793:33713,38794:38972,38795:38647,38796:27931,38797:32097,38798:33853,38799:37226,38800:20081,38801:21365,38802:23888,38803:27396,38804:28651,38805:34253,38806:34349,38807:35239,38808:21033,38809:21519,38810:23653,38811:26446,38812:26792,38813:29702,38814:29827,38815:30178,38816:35023,38817:35041,38818:37324,38819:38626,38820:38520,38821:24459,38822:29575,38823:31435,38824:33870,38825:25504,38826:30053,38827:21129,38828:27969,38829:28316,38830:29705,38831:30041,38832:30827,38833:31890,38834:38534,38835:31452,38836:40845,38837:20406,38838:24942,38839:26053,38840:34396,38841:20102,38842:20142,38843:20698,38844:20001,38845:20940,38846:23534,38847:26009,38848:26753,38849:28092,38850:29471,38851:30274,38852:30637,38853:31260,38854:31975,38855:33391,38856:35538,38857:36988,38858:37327,38859:38517,38860:38936,38861:21147,38862:32209,38863:20523,38864:21400,38865:26519,38866:28107,38867:29136,38868:29747,38869:33256,38870:36650,38871:38563,38872:40023,38873:40607,38874:29792,38875:22593,38876:28057,38877:32047,38878:39006,38879:20196,38880:20278,38881:20363,38882:20919,38883:21169,38884:23994,38885:24604,38886:29618,38887:31036,38888:33491,38889:37428,38890:38583,38891:38646,38892:38666,38893:40599,38894:40802,38895:26278,38896:27508,38897:21015,38898:21155,38899:28872,38900:35010,38901:24265,38902:24651,38903:24976,38904:28451,38905:29001,38906:31806,38907:32244,38908:32879,38976:34030,38977:36899,38978:37676,38979:21570,38980:39791,38981:27347,38982:28809,38983:36034,38984:36335,38985:38706,38986:21172,38987:23105,38988:24266,38989:24324,38990:26391,38991:27004,38992:27028,38993:28010,38994:28431,38995:29282,38996:29436,38997:31725,38998:32769,38999:32894,39e3:34635,39001:37070,39002:20845,39003:40595,39004:31108,39005:32907,39006:37682,39007:35542,39008:20525,39009:21644,39010:35441,39011:27498,39012:36036,39013:33031,39014:24785,39015:26528,39016:40434,39017:20121,39018:20120,39019:39952,39020:35435,39021:34241,39022:34152,39023:26880,39024:28286,39025:30871,39026:33109,39071:24332,39072:19984,39073:19989,39074:20010,39075:20017,39076:20022,39077:20028,39078:20031,39079:20034,39080:20054,39081:20056,39082:20098,39083:20101,39084:35947,39085:20106,39086:33298,39087:24333,39088:20110,39089:20126,39090:20127,39091:20128,39092:20130,39093:20144,39094:20147,39095:20150,39096:20174,39097:20173,39098:20164,39099:20166,39100:20162,39101:20183,39102:20190,39103:20205,39104:20191,39105:20215,39106:20233,39107:20314,39108:20272,39109:20315,39110:20317,39111:20311,39112:20295,39113:20342,39114:20360,39115:20367,39116:20376,39117:20347,39118:20329,39119:20336,39120:20369,39121:20335,39122:20358,39123:20374,39124:20760,39125:20436,39126:20447,39127:20430,39128:20440,39129:20443,39130:20433,39131:20442,39132:20432,39133:20452,39134:20453,39135:20506,39136:20520,39137:20500,39138:20522,39139:20517,39140:20485,39141:20252,39142:20470,39143:20513,39144:20521,39145:20524,39146:20478,39147:20463,39148:20497,39149:20486,39150:20547,39151:20551,39152:26371,39153:20565,39154:20560,39155:20552,39156:20570,39157:20566,39158:20588,39159:20600,39160:20608,39161:20634,39162:20613,39163:20660,39164:20658,39232:20681,39233:20682,39234:20659,39235:20674,39236:20694,39237:20702,39238:20709,39239:20717,39240:20707,39241:20718,39242:20729,39243:20725,39244:20745,39245:20737,39246:20738,39247:20758,39248:20757,39249:20756,39250:20762,39251:20769,39252:20794,39253:20791,39254:20796,39255:20795,39256:20799,39257:20800,39258:20818,39259:20812,39260:20820,39261:20834,39262:31480,39263:20841,39264:20842,39265:20846,39266:20864,39267:20866,39268:22232,39269:20876,39270:20873,39271:20879,39272:20881,39273:20883,39274:20885,39275:20886,39276:20900,39277:20902,39278:20898,39279:20905,39280:20906,39281:20907,39282:20915,39283:20913,39284:20914,39285:20912,39286:20917,39287:20925,39288:20933,39289:20937,39290:20955,39291:20960,39292:34389,39293:20969,39294:20973,39296:20976,39297:20981,39298:20990,39299:20996,39300:21003,39301:21012,39302:21006,39303:21031,39304:21034,39305:21038,39306:21043,39307:21049,39308:21071,39309:21060,39310:21067,39311:21068,39312:21086,39313:21076,39314:21098,39315:21108,39316:21097,39317:21107,39318:21119,39319:21117,39320:21133,39321:21140,39322:21138,39323:21105,39324:21128,39325:21137,39326:36776,39327:36775,39328:21164,39329:21165,39330:21180,39331:21173,39332:21185,39333:21197,39334:21207,39335:21214,39336:21219,39337:21222,39338:39149,39339:21216,39340:21235,39341:21237,39342:21240,39343:21241,39344:21254,39345:21256,39346:30008,39347:21261,39348:21264,39349:21263,39350:21269,39351:21274,39352:21283,39353:21295,39354:21297,39355:21299,39356:21304,39357:21312,39358:21318,39359:21317,39360:19991,39361:21321,39362:21325,39363:20950,39364:21342,39365:21353,39366:21358,39367:22808,39368:21371,39369:21367,39370:21378,39371:21398,39372:21408,39373:21414,39374:21413,39375:21422,39376:21424,39377:21430,39378:21443,39379:31762,39380:38617,39381:21471,39382:26364,39383:29166,39384:21486,39385:21480,39386:21485,39387:21498,39388:21505,39389:21565,39390:21568,39391:21548,39392:21549,39393:21564,39394:21550,39395:21558,39396:21545,39397:21533,39398:21582,39399:21647,39400:21621,39401:21646,39402:21599,39403:21617,39404:21623,39405:21616,39406:21650,39407:21627,39408:21632,39409:21622,39410:21636,39411:21648,39412:21638,39413:21703,39414:21666,39415:21688,39416:21669,39417:21676,39418:21700,39419:21704,39420:21672,39488:21675,39489:21698,39490:21668,39491:21694,39492:21692,39493:21720,39494:21733,39495:21734,39496:21775,39497:21780,39498:21757,39499:21742,39500:21741,39501:21754,39502:21730,39503:21817,39504:21824,39505:21859,39506:21836,39507:21806,39508:21852,39509:21829,39510:21846,39511:21847,39512:21816,39513:21811,39514:21853,39515:21913,39516:21888,39517:21679,39518:21898,39519:21919,39520:21883,39521:21886,39522:21912,39523:21918,39524:21934,39525:21884,39526:21891,39527:21929,39528:21895,39529:21928,39530:21978,39531:21957,39532:21983,39533:21956,39534:21980,39535:21988,39536:21972,39537:22036,39538:22007,39539:22038,39540:22014,39541:22013,39542:22043,39543:22009,39544:22094,39545:22096,39546:29151,39547:22068,39548:22070,39549:22066,39550:22072,39552:22123,39553:22116,39554:22063,39555:22124,39556:22122,39557:22150,39558:22144,39559:22154,39560:22176,39561:22164,39562:22159,39563:22181,39564:22190,39565:22198,39566:22196,39567:22210,39568:22204,39569:22209,39570:22211,39571:22208,39572:22216,39573:22222,39574:22225,39575:22227,39576:22231,39577:22254,39578:22265,39579:22272,39580:22271,39581:22276,39582:22281,39583:22280,39584:22283,39585:22285,39586:22291,39587:22296,39588:22294,39589:21959,39590:22300,39591:22310,39592:22327,39593:22328,39594:22350,39595:22331,39596:22336,39597:22351,39598:22377,39599:22464,39600:22408,39601:22369,39602:22399,39603:22409,39604:22419,39605:22432,39606:22451,39607:22436,39608:22442,39609:22448,39610:22467,39611:22470,39612:22484,39613:22482,39614:22483,39615:22538,39616:22486,39617:22499,39618:22539,39619:22553,39620:22557,39621:22642,39622:22561,39623:22626,39624:22603,39625:22640,39626:27584,39627:22610,39628:22589,39629:22649,39630:22661,39631:22713,39632:22687,39633:22699,39634:22714,39635:22750,39636:22715,39637:22712,39638:22702,39639:22725,39640:22739,39641:22737,39642:22743,39643:22745,39644:22744,39645:22757,39646:22748,39647:22756,39648:22751,39649:22767,39650:22778,39651:22777,39652:22779,39653:22780,39654:22781,39655:22786,39656:22794,39657:22800,39658:22811,39659:26790,39660:22821,39661:22828,39662:22829,39663:22834,39664:22840,39665:22846,39666:31442,39667:22869,39668:22864,39669:22862,39670:22874,39671:22872,39672:22882,39673:22880,39674:22887,39675:22892,39676:22889,39744:22904,39745:22913,39746:22941,39747:20318,39748:20395,39749:22947,39750:22962,39751:22982,39752:23016,39753:23004,39754:22925,39755:23001,39756:23002,39757:23077,39758:23071,39759:23057,39760:23068,39761:23049,39762:23066,39763:23104,39764:23148,39765:23113,39766:23093,39767:23094,39768:23138,39769:23146,39770:23194,39771:23228,39772:23230,39773:23243,39774:23234,39775:23229,39776:23267,39777:23255,39778:23270,39779:23273,39780:23254,39781:23290,39782:23291,39783:23308,39784:23307,39785:23318,39786:23346,39787:23248,39788:23338,39789:23350,39790:23358,39791:23363,39792:23365,39793:23360,39794:23377,39795:23381,39796:23386,39797:23387,39798:23397,39799:23401,39800:23408,39801:23411,39802:23413,39803:23416,39804:25992,39805:23418,39806:23424,39808:23427,39809:23462,39810:23480,39811:23491,39812:23495,39813:23497,39814:23508,39815:23504,39816:23524,39817:23526,39818:23522,39819:23518,39820:23525,39821:23531,39822:23536,39823:23542,39824:23539,39825:23557,39826:23559,39827:23560,39828:23565,39829:23571,39830:23584,39831:23586,39832:23592,39833:23608,39834:23609,39835:23617,39836:23622,39837:23630,39838:23635,39839:23632,39840:23631,39841:23409,39842:23660,39843:23662,39844:20066,39845:23670,39846:23673,39847:23692,39848:23697,39849:23700,39850:22939,39851:23723,39852:23739,39853:23734,39854:23740,39855:23735,39856:23749,39857:23742,39858:23751,39859:23769,39860:23785,39861:23805,39862:23802,39863:23789,39864:23948,39865:23786,39866:23819,39867:23829,39868:23831,39869:23900,39870:23839,39871:23835,39872:23825,39873:23828,39874:23842,39875:23834,39876:23833,39877:23832,39878:23884,39879:23890,39880:23886,39881:23883,39882:23916,39883:23923,39884:23926,39885:23943,39886:23940,39887:23938,39888:23970,39889:23965,39890:23980,39891:23982,39892:23997,39893:23952,39894:23991,39895:23996,39896:24009,39897:24013,39898:24019,39899:24018,39900:24022,39901:24027,39902:24043,39903:24050,39904:24053,39905:24075,39906:24090,39907:24089,39908:24081,39909:24091,39910:24118,39911:24119,39912:24132,39913:24131,39914:24128,39915:24142,39916:24151,39917:24148,39918:24159,39919:24162,39920:24164,39921:24135,39922:24181,39923:24182,39924:24186,39925:40636,39926:24191,39927:24224,39928:24257,39929:24258,39930:24264,39931:24272,39932:24271,4e4:24278,40001:24291,40002:24285,40003:24282,40004:24283,40005:24290,40006:24289,40007:24296,40008:24297,40009:24300,40010:24305,40011:24307,40012:24304,40013:24308,40014:24312,40015:24318,40016:24323,40017:24329,40018:24413,40019:24412,40020:24331,40021:24337,40022:24342,40023:24361,40024:24365,40025:24376,40026:24385,40027:24392,40028:24396,40029:24398,40030:24367,40031:24401,40032:24406,40033:24407,40034:24409,40035:24417,40036:24429,40037:24435,40038:24439,40039:24451,40040:24450,40041:24447,40042:24458,40043:24456,40044:24465,40045:24455,40046:24478,40047:24473,40048:24472,40049:24480,40050:24488,40051:24493,40052:24508,40053:24534,40054:24571,40055:24548,40056:24568,40057:24561,40058:24541,40059:24755,40060:24575,40061:24609,40062:24672,40064:24601,40065:24592,40066:24617,40067:24590,40068:24625,40069:24603,40070:24597,40071:24619,40072:24614,40073:24591,40074:24634,40075:24666,40076:24641,40077:24682,40078:24695,40079:24671,40080:24650,40081:24646,40082:24653,40083:24675,40084:24643,40085:24676,40086:24642,40087:24684,40088:24683,40089:24665,40090:24705,40091:24717,40092:24807,40093:24707,40094:24730,40095:24708,40096:24731,40097:24726,40098:24727,40099:24722,40100:24743,40101:24715,40102:24801,40103:24760,40104:24800,40105:24787,40106:24756,40107:24560,40108:24765,40109:24774,40110:24757,40111:24792,40112:24909,40113:24853,40114:24838,40115:24822,40116:24823,40117:24832,40118:24820,40119:24826,40120:24835,40121:24865,40122:24827,40123:24817,40124:24845,40125:24846,40126:24903,40127:24894,40128:24872,40129:24871,40130:24906,40131:24895,40132:24892,40133:24876,40134:24884,40135:24893,40136:24898,40137:24900,40138:24947,40139:24951,40140:24920,40141:24921,40142:24922,40143:24939,40144:24948,40145:24943,40146:24933,40147:24945,40148:24927,40149:24925,40150:24915,40151:24949,40152:24985,40153:24982,40154:24967,40155:25004,40156:24980,40157:24986,40158:24970,40159:24977,40160:25003,40161:25006,40162:25036,40163:25034,40164:25033,40165:25079,40166:25032,40167:25027,40168:25030,40169:25018,40170:25035,40171:32633,40172:25037,40173:25062,40174:25059,40175:25078,40176:25082,40177:25076,40178:25087,40179:25085,40180:25084,40181:25086,40182:25088,40183:25096,40184:25097,40185:25101,40186:25100,40187:25108,40188:25115,40256:25118,40257:25121,40258:25130,40259:25134,40260:25136,40261:25138,40262:25139,40263:25153,40264:25166,40265:25182,40266:25187,40267:25179,40268:25184,40269:25192,40270:25212,40271:25218,40272:25225,40273:25214,40274:25234,40275:25235,40276:25238,40277:25300,40278:25219,40279:25236,40280:25303,40281:25297,40282:25275,40283:25295,40284:25343,40285:25286,40286:25812,40287:25288,40288:25308,40289:25292,40290:25290,40291:25282,40292:25287,40293:25243,40294:25289,40295:25356,40296:25326,40297:25329,40298:25383,40299:25346,40300:25352,40301:25327,40302:25333,40303:25424,40304:25406,40305:25421,40306:25628,40307:25423,40308:25494,40309:25486,40310:25472,40311:25515,40312:25462,40313:25507,40314:25487,40315:25481,40316:25503,40317:25525,40318:25451,40320:25449,40321:25534,40322:25577,40323:25536,40324:25542,40325:25571,40326:25545,40327:25554,40328:25590,40329:25540,40330:25622,40331:25652,40332:25606,40333:25619,40334:25638,40335:25654,40336:25885,40337:25623,40338:25640,40339:25615,40340:25703,40341:25711,40342:25718,40343:25678,40344:25898,40345:25749,40346:25747,40347:25765,40348:25769,40349:25736,40350:25788,40351:25818,40352:25810,40353:25797,40354:25799,40355:25787,40356:25816,40357:25794,40358:25841,40359:25831,40360:33289,40361:25824,40362:25825,40363:25260,40364:25827,40365:25839,40366:25900,40367:25846,40368:25844,40369:25842,40370:25850,40371:25856,40372:25853,40373:25880,40374:25884,40375:25861,40376:25892,40377:25891,40378:25899,40379:25908,40380:25909,40381:25911,40382:25910,40383:25912,40384:30027,40385:25928,40386:25942,40387:25941,40388:25933,40389:25944,40390:25950,40391:25949,40392:25970,40393:25976,40394:25986,40395:25987,40396:35722,40397:26011,40398:26015,40399:26027,40400:26039,40401:26051,40402:26054,40403:26049,40404:26052,40405:26060,40406:26066,40407:26075,40408:26073,40409:26080,40410:26081,40411:26097,40412:26482,40413:26122,40414:26115,40415:26107,40416:26483,40417:26165,40418:26166,40419:26164,40420:26140,40421:26191,40422:26180,40423:26185,40424:26177,40425:26206,40426:26205,40427:26212,40428:26215,40429:26216,40430:26207,40431:26210,40432:26224,40433:26243,40434:26248,40435:26254,40436:26249,40437:26244,40438:26264,40439:26269,40440:26305,40441:26297,40442:26313,40443:26302,40444:26300,40512:26308,40513:26296,40514:26326,40515:26330,40516:26336,40517:26175,40518:26342,40519:26345,40520:26352,40521:26357,40522:26359,40523:26383,40524:26390,40525:26398,40526:26406,40527:26407,40528:38712,40529:26414,40530:26431,40531:26422,40532:26433,40533:26424,40534:26423,40535:26438,40536:26462,40537:26464,40538:26457,40539:26467,40540:26468,40541:26505,40542:26480,40543:26537,40544:26492,40545:26474,40546:26508,40547:26507,40548:26534,40549:26529,40550:26501,40551:26551,40552:26607,40553:26548,40554:26604,40555:26547,40556:26601,40557:26552,40558:26596,40559:26590,40560:26589,40561:26594,40562:26606,40563:26553,40564:26574,40565:26566,40566:26599,40567:27292,40568:26654,40569:26694,40570:26665,40571:26688,40572:26701,40573:26674,40574:26702,40576:26803,40577:26667,40578:26713,40579:26723,40580:26743,40581:26751,40582:26783,40583:26767,40584:26797,40585:26772,40586:26781,40587:26779,40588:26755,40589:27310,40590:26809,40591:26740,40592:26805,40593:26784,40594:26810,40595:26895,40596:26765,40597:26750,40598:26881,40599:26826,40600:26888,40601:26840,40602:26914,40603:26918,40604:26849,40605:26892,40606:26829,40607:26836,40608:26855,40609:26837,40610:26934,40611:26898,40612:26884,40613:26839,40614:26851,40615:26917,40616:26873,40617:26848,40618:26863,40619:26920,40620:26922,40621:26906,40622:26915,40623:26913,40624:26822,40625:27001,40626:26999,40627:26972,40628:27e3,40629:26987,40630:26964,40631:27006,40632:26990,40633:26937,40634:26996,40635:26941,40636:26969,40637:26928,40638:26977,40639:26974,40640:26973,40641:27009,40642:26986,40643:27058,40644:27054,40645:27088,40646:27071,40647:27073,40648:27091,40649:27070,40650:27086,40651:23528,40652:27082,40653:27101,40654:27067,40655:27075,40656:27047,40657:27182,40658:27025,40659:27040,40660:27036,40661:27029,40662:27060,40663:27102,40664:27112,40665:27138,40666:27163,40667:27135,40668:27402,40669:27129,40670:27122,40671:27111,40672:27141,40673:27057,40674:27166,40675:27117,40676:27156,40677:27115,40678:27146,40679:27154,40680:27329,40681:27171,40682:27155,40683:27204,40684:27148,40685:27250,40686:27190,40687:27256,40688:27207,40689:27234,40690:27225,40691:27238,40692:27208,40693:27192,40694:27170,40695:27280,40696:27277,40697:27296,40698:27268,40699:27298,40700:27299,40768:27287,40769:34327,40770:27323,40771:27331,40772:27330,40773:27320,40774:27315,40775:27308,40776:27358,40777:27345,40778:27359,40779:27306,40780:27354,40781:27370,40782:27387,40783:27397,40784:34326,40785:27386,40786:27410,40787:27414,40788:39729,40789:27423,40790:27448,40791:27447,40792:30428,40793:27449,40794:39150,40795:27463,40796:27459,40797:27465,40798:27472,40799:27481,40800:27476,40801:27483,40802:27487,40803:27489,40804:27512,40805:27513,40806:27519,40807:27520,40808:27524,40809:27523,40810:27533,40811:27544,40812:27541,40813:27550,40814:27556,40815:27562,40816:27563,40817:27567,40818:27570,40819:27569,40820:27571,40821:27575,40822:27580,40823:27590,40824:27595,40825:27603,40826:27615,40827:27628,40828:27627,40829:27635,40830:27631,40832:40638,40833:27656,40834:27667,40835:27668,40836:27675,40837:27684,40838:27683,40839:27742,40840:27733,40841:27746,40842:27754,40843:27778,40844:27789,40845:27802,40846:27777,40847:27803,40848:27774,40849:27752,40850:27763,40851:27794,40852:27792,40853:27844,40854:27889,40855:27859,40856:27837,40857:27863,40858:27845,40859:27869,40860:27822,40861:27825,40862:27838,40863:27834,40864:27867,40865:27887,40866:27865,40867:27882,40868:27935,40869:34893,40870:27958,40871:27947,40872:27965,40873:27960,40874:27929,40875:27957,40876:27955,40877:27922,40878:27916,40879:28003,40880:28051,40881:28004,40882:27994,40883:28025,40884:27993,40885:28046,40886:28053,40887:28644,40888:28037,40889:28153,40890:28181,40891:28170,40892:28085,40893:28103,40894:28134,40895:28088,40896:28102,40897:28140,40898:28126,40899:28108,40900:28136,40901:28114,40902:28101,40903:28154,40904:28121,40905:28132,40906:28117,40907:28138,40908:28142,40909:28205,40910:28270,40911:28206,40912:28185,40913:28274,40914:28255,40915:28222,40916:28195,40917:28267,40918:28203,40919:28278,40920:28237,40921:28191,40922:28227,40923:28218,40924:28238,40925:28196,40926:28415,40927:28189,40928:28216,40929:28290,40930:28330,40931:28312,40932:28361,40933:28343,40934:28371,40935:28349,40936:28335,40937:28356,40938:28338,40939:28372,40940:28373,40941:28303,40942:28325,40943:28354,40944:28319,40945:28481,40946:28433,40947:28748,40948:28396,40949:28408,40950:28414,40951:28479,40952:28402,40953:28465,40954:28399,40955:28466,40956:28364,161:65377,162:65378,163:65379,164:65380,165:65381,166:65382,167:65383,168:65384,169:65385,170:65386,171:65387,172:65388,173:65389,174:65390,175:65391,176:65392,177:65393,178:65394,179:65395,180:65396,181:65397,182:65398,183:65399,184:65400,185:65401,186:65402,187:65403,188:65404,189:65405,190:65406,191:65407,192:65408,193:65409,194:65410,195:65411,196:65412,197:65413,198:65414,199:65415,200:65416,201:65417,202:65418,203:65419,204:65420,205:65421,206:65422,207:65423,208:65424,209:65425,210:65426,211:65427,212:65428,213:65429,214:65430,215:65431,216:65432,217:65433,218:65434,219:65435,220:65436,221:65437,222:65438,223:65439,57408:28478,57409:28435,57410:28407,57411:28550,57412:28538,57413:28536,57414:28545,57415:28544,57416:28527,57417:28507,57418:28659,57419:28525,57420:28546,57421:28540,57422:28504,57423:28558,57424:28561,57425:28610,57426:28518,57427:28595,57428:28579,57429:28577,57430:28580,57431:28601,57432:28614,57433:28586,57434:28639,57435:28629,57436:28652,57437:28628,57438:28632,57439:28657,57440:28654,57441:28635,57442:28681,57443:28683,57444:28666,57445:28689,57446:28673,57447:28687,57448:28670,57449:28699,57450:28698,57451:28532,57452:28701,57453:28696,57454:28703,57455:28720,57456:28734,57457:28722,57458:28753,57459:28771,57460:28825,57461:28818,57462:28847,57463:28913,57464:28844,57465:28856,57466:28851,57467:28846,57468:28895,57469:28875,57470:28893,57472:28889,57473:28937,57474:28925,57475:28956,57476:28953,57477:29029,57478:29013,57479:29064,57480:29030,57481:29026,57482:29004,57483:29014,57484:29036,57485:29071,57486:29179,57487:29060,57488:29077,57489:29096,57490:29100,57491:29143,57492:29113,57493:29118,57494:29138,57495:29129,57496:29140,57497:29134,57498:29152,57499:29164,57500:29159,57501:29173,57502:29180,57503:29177,57504:29183,57505:29197,57506:29200,57507:29211,57508:29224,57509:29229,57510:29228,57511:29232,57512:29234,57513:29243,57514:29244,57515:29247,57516:29248,57517:29254,57518:29259,57519:29272,57520:29300,57521:29310,57522:29314,57523:29313,57524:29319,57525:29330,57526:29334,57527:29346,57528:29351,57529:29369,57530:29362,57531:29379,57532:29382,57533:29380,57534:29390,57535:29394,57536:29410,57537:29408,57538:29409,57539:29433,57540:29431,57541:20495,57542:29463,57543:29450,57544:29468,57545:29462,57546:29469,57547:29492,57548:29487,57549:29481,57550:29477,57551:29502,57552:29518,57553:29519,57554:40664,57555:29527,57556:29546,57557:29544,57558:29552,57559:29560,57560:29557,57561:29563,57562:29562,57563:29640,57564:29619,57565:29646,57566:29627,57567:29632,57568:29669,57569:29678,57570:29662,57571:29858,57572:29701,57573:29807,57574:29733,57575:29688,57576:29746,57577:29754,57578:29781,57579:29759,57580:29791,57581:29785,57582:29761,57583:29788,57584:29801,57585:29808,57586:29795,57587:29802,57588:29814,57589:29822,57590:29835,57591:29854,57592:29863,57593:29898,57594:29903,57595:29908,57596:29681,57664:29920,57665:29923,57666:29927,57667:29929,57668:29934,57669:29938,57670:29936,57671:29937,57672:29944,57673:29943,57674:29956,57675:29955,57676:29957,57677:29964,57678:29966,57679:29965,57680:29973,57681:29971,57682:29982,57683:29990,57684:29996,57685:30012,57686:30020,57687:30029,57688:30026,57689:30025,57690:30043,57691:30022,57692:30042,57693:30057,57694:30052,57695:30055,57696:30059,57697:30061,57698:30072,57699:30070,57700:30086,57701:30087,57702:30068,57703:30090,57704:30089,57705:30082,57706:30100,57707:30106,57708:30109,57709:30117,57710:30115,57711:30146,57712:30131,57713:30147,57714:30133,57715:30141,57716:30136,57717:30140,57718:30129,57719:30157,57720:30154,57721:30162,57722:30169,57723:30179,57724:30174,57725:30206,57726:30207,57728:30204,57729:30209,57730:30192,57731:30202,57732:30194,57733:30195,57734:30219,57735:30221,57736:30217,57737:30239,57738:30247,57739:30240,57740:30241,57741:30242,57742:30244,57743:30260,57744:30256,57745:30267,57746:30279,57747:30280,57748:30278,57749:30300,57750:30296,57751:30305,57752:30306,57753:30312,57754:30313,57755:30314,57756:30311,57757:30316,57758:30320,57759:30322,57760:30326,57761:30328,57762:30332,57763:30336,57764:30339,57765:30344,57766:30347,57767:30350,57768:30358,57769:30355,57770:30361,57771:30362,57772:30384,57773:30388,57774:30392,57775:30393,57776:30394,57777:30402,57778:30413,57779:30422,57780:30418,57781:30430,57782:30433,57783:30437,57784:30439,57785:30442,57786:34351,57787:30459,57788:30472,57789:30471,57790:30468,57791:30505,57792:30500,57793:30494,57794:30501,57795:30502,57796:30491,57797:30519,57798:30520,57799:30535,57800:30554,57801:30568,57802:30571,57803:30555,57804:30565,57805:30591,57806:30590,57807:30585,57808:30606,57809:30603,57810:30609,57811:30624,57812:30622,57813:30640,57814:30646,57815:30649,57816:30655,57817:30652,57818:30653,57819:30651,57820:30663,57821:30669,57822:30679,57823:30682,57824:30684,57825:30691,57826:30702,57827:30716,57828:30732,57829:30738,57830:31014,57831:30752,57832:31018,57833:30789,57834:30862,57835:30836,57836:30854,57837:30844,57838:30874,57839:30860,57840:30883,57841:30901,57842:30890,57843:30895,57844:30929,57845:30918,57846:30923,57847:30932,57848:30910,57849:30908,57850:30917,57851:30922,57852:30956,57920:30951,57921:30938,57922:30973,57923:30964,57924:30983,57925:30994,57926:30993,57927:31001,57928:31020,57929:31019,57930:31040,57931:31072,57932:31063,57933:31071,57934:31066,57935:31061,57936:31059,57937:31098,57938:31103,57939:31114,57940:31133,57941:31143,57942:40779,57943:31146,57944:31150,57945:31155,57946:31161,57947:31162,57948:31177,57949:31189,57950:31207,57951:31212,57952:31201,57953:31203,57954:31240,57955:31245,57956:31256,57957:31257,57958:31264,57959:31263,57960:31104,57961:31281,57962:31291,57963:31294,57964:31287,57965:31299,57966:31319,57967:31305,57968:31329,57969:31330,57970:31337,57971:40861,57972:31344,57973:31353,57974:31357,57975:31368,57976:31383,57977:31381,57978:31384,57979:31382,57980:31401,57981:31432,57982:31408,57984:31414,57985:31429,57986:31428,57987:31423,57988:36995,57989:31431,57990:31434,57991:31437,57992:31439,57993:31445,57994:31443,57995:31449,57996:31450,57997:31453,57998:31457,57999:31458,58e3:31462,58001:31469,58002:31472,58003:31490,58004:31503,58005:31498,58006:31494,58007:31539,58008:31512,58009:31513,58010:31518,58011:31541,58012:31528,58013:31542,58014:31568,58015:31610,58016:31492,58017:31565,58018:31499,58019:31564,58020:31557,58021:31605,58022:31589,58023:31604,58024:31591,58025:31600,58026:31601,58027:31596,58028:31598,58029:31645,58030:31640,58031:31647,58032:31629,58033:31644,58034:31642,58035:31627,58036:31634,58037:31631,58038:31581,58039:31641,58040:31691,58041:31681,58042:31692,58043:31695,58044:31668,58045:31686,58046:31709,58047:31721,58048:31761,58049:31764,58050:31718,58051:31717,58052:31840,58053:31744,58054:31751,58055:31763,58056:31731,58057:31735,58058:31767,58059:31757,58060:31734,58061:31779,58062:31783,58063:31786,58064:31775,58065:31799,58066:31787,58067:31805,58068:31820,58069:31811,58070:31828,58071:31823,58072:31808,58073:31824,58074:31832,58075:31839,58076:31844,58077:31830,58078:31845,58079:31852,58080:31861,58081:31875,58082:31888,58083:31908,58084:31917,58085:31906,58086:31915,58087:31905,58088:31912,58089:31923,58090:31922,58091:31921,58092:31918,58093:31929,58094:31933,58095:31936,58096:31941,58097:31938,58098:31960,58099:31954,58100:31964,58101:31970,58102:39739,58103:31983,58104:31986,58105:31988,58106:31990,58107:31994,58108:32006,58176:32002,58177:32028,58178:32021,58179:32010,58180:32069,58181:32075,58182:32046,58183:32050,58184:32063,58185:32053,58186:32070,58187:32115,58188:32086,58189:32078,58190:32114,58191:32104,58192:32110,58193:32079,58194:32099,58195:32147,58196:32137,58197:32091,58198:32143,58199:32125,58200:32155,58201:32186,58202:32174,58203:32163,58204:32181,58205:32199,58206:32189,58207:32171,58208:32317,58209:32162,58210:32175,58211:32220,58212:32184,58213:32159,58214:32176,58215:32216,58216:32221,58217:32228,58218:32222,58219:32251,58220:32242,58221:32225,58222:32261,58223:32266,58224:32291,58225:32289,58226:32274,58227:32305,58228:32287,58229:32265,58230:32267,58231:32290,58232:32326,58233:32358,58234:32315,58235:32309,58236:32313,58237:32323,58238:32311,58240:32306,58241:32314,58242:32359,58243:32349,58244:32342,58245:32350,58246:32345,58247:32346,58248:32377,58249:32362,58250:32361,58251:32380,58252:32379,58253:32387,58254:32213,58255:32381,58256:36782,58257:32383,58258:32392,58259:32393,58260:32396,58261:32402,58262:32400,58263:32403,58264:32404,58265:32406,58266:32398,58267:32411,58268:32412,58269:32568,58270:32570,58271:32581,58272:32588,58273:32589,58274:32590,58275:32592,58276:32593,58277:32597,58278:32596,58279:32600,58280:32607,58281:32608,58282:32616,58283:32617,58284:32615,58285:32632,58286:32642,58287:32646,58288:32643,58289:32648,58290:32647,58291:32652,58292:32660,58293:32670,58294:32669,58295:32666,58296:32675,58297:32687,58298:32690,58299:32697,58300:32686,58301:32694,58302:32696,58303:35697,58304:32709,58305:32710,58306:32714,58307:32725,58308:32724,58309:32737,58310:32742,58311:32745,58312:32755,58313:32761,58314:39132,58315:32774,58316:32772,58317:32779,58318:32786,58319:32792,58320:32793,58321:32796,58322:32801,58323:32808,58324:32831,58325:32827,58326:32842,58327:32838,58328:32850,58329:32856,58330:32858,58331:32863,58332:32866,58333:32872,58334:32883,58335:32882,58336:32880,58337:32886,58338:32889,58339:32893,58340:32895,58341:32900,58342:32902,58343:32901,58344:32923,58345:32915,58346:32922,58347:32941,58348:20880,58349:32940,58350:32987,58351:32997,58352:32985,58353:32989,58354:32964,58355:32986,58356:32982,58357:33033,58358:33007,58359:33009,58360:33051,58361:33065,58362:33059,58363:33071,58364:33099,58432:38539,58433:33094,58434:33086,58435:33107,58436:33105,58437:33020,58438:33137,58439:33134,58440:33125,58441:33126,58442:33140,58443:33155,58444:33160,58445:33162,58446:33152,58447:33154,58448:33184,58449:33173,58450:33188,58451:33187,58452:33119,58453:33171,58454:33193,58455:33200,58456:33205,58457:33214,58458:33208,58459:33213,58460:33216,58461:33218,58462:33210,58463:33225,58464:33229,58465:33233,58466:33241,58467:33240,58468:33224,58469:33242,58470:33247,58471:33248,58472:33255,58473:33274,58474:33275,58475:33278,58476:33281,58477:33282,58478:33285,58479:33287,58480:33290,58481:33293,58482:33296,58483:33302,58484:33321,58485:33323,58486:33336,58487:33331,58488:33344,58489:33369,58490:33368,58491:33373,58492:33370,58493:33375,58494:33380,58496:33378,58497:33384,58498:33386,58499:33387,58500:33326,58501:33393,58502:33399,58503:33400,58504:33406,58505:33421,58506:33426,58507:33451,58508:33439,58509:33467,58510:33452,58511:33505,58512:33507,58513:33503,58514:33490,58515:33524,58516:33523,58517:33530,58518:33683,58519:33539,58520:33531,58521:33529,58522:33502,58523:33542,58524:33500,58525:33545,58526:33497,58527:33589,58528:33588,58529:33558,58530:33586,58531:33585,58532:33600,58533:33593,58534:33616,58535:33605,58536:33583,58537:33579,58538:33559,58539:33560,58540:33669,58541:33690,58542:33706,58543:33695,58544:33698,58545:33686,58546:33571,58547:33678,58548:33671,58549:33674,58550:33660,58551:33717,58552:33651,58553:33653,58554:33696,58555:33673,58556:33704,58557:33780,58558:33811,58559:33771,58560:33742,58561:33789,58562:33795,58563:33752,58564:33803,58565:33729,58566:33783,58567:33799,58568:33760,58569:33778,58570:33805,58571:33826,58572:33824,58573:33725,58574:33848,58575:34054,58576:33787,58577:33901,58578:33834,58579:33852,58580:34138,58581:33924,58582:33911,58583:33899,58584:33965,58585:33902,58586:33922,58587:33897,58588:33862,58589:33836,58590:33903,58591:33913,58592:33845,58593:33994,58594:33890,58595:33977,58596:33983,58597:33951,58598:34009,58599:33997,58600:33979,58601:34010,58602:34e3,58603:33985,58604:33990,58605:34006,58606:33953,58607:34081,58608:34047,58609:34036,58610:34071,58611:34072,58612:34092,58613:34079,58614:34069,58615:34068,58616:34044,58617:34112,58618:34147,58619:34136,58620:34120,58688:34113,58689:34306,58690:34123,58691:34133,58692:34176,58693:34212,58694:34184,58695:34193,58696:34186,58697:34216,58698:34157,58699:34196,58700:34203,58701:34282,58702:34183,58703:34204,58704:34167,58705:34174,58706:34192,58707:34249,58708:34234,58709:34255,58710:34233,58711:34256,58712:34261,58713:34269,58714:34277,58715:34268,58716:34297,58717:34314,58718:34323,58719:34315,58720:34302,58721:34298,58722:34310,58723:34338,58724:34330,58725:34352,58726:34367,58727:34381,58728:20053,58729:34388,58730:34399,58731:34407,58732:34417,58733:34451,58734:34467,58735:34473,58736:34474,58737:34443,58738:34444,58739:34486,58740:34479,58741:34500,58742:34502,58743:34480,58744:34505,58745:34851,58746:34475,58747:34516,58748:34526,58749:34537,58750:34540,58752:34527,58753:34523,58754:34543,58755:34578,58756:34566,58757:34568,58758:34560,58759:34563,58760:34555,58761:34577,58762:34569,58763:34573,58764:34553,58765:34570,58766:34612,58767:34623,58768:34615,58769:34619,58770:34597,58771:34601,58772:34586,58773:34656,58774:34655,58775:34680,58776:34636,58777:34638,58778:34676,58779:34647,58780:34664,58781:34670,58782:34649,58783:34643,58784:34659,58785:34666,58786:34821,58787:34722,58788:34719,58789:34690,58790:34735,58791:34763,58792:34749,58793:34752,58794:34768,58795:38614,58796:34731,58797:34756,58798:34739,58799:34759,58800:34758,58801:34747,58802:34799,58803:34802,58804:34784,58805:34831,58806:34829,58807:34814,58808:34806,58809:34807,58810:34830,58811:34770,58812:34833,58813:34838,58814:34837,58815:34850,58816:34849,58817:34865,58818:34870,58819:34873,58820:34855,58821:34875,58822:34884,58823:34882,58824:34898,58825:34905,58826:34910,58827:34914,58828:34923,58829:34945,58830:34942,58831:34974,58832:34933,58833:34941,58834:34997,58835:34930,58836:34946,58837:34967,58838:34962,58839:34990,58840:34969,58841:34978,58842:34957,58843:34980,58844:34992,58845:35007,58846:34993,58847:35011,58848:35012,58849:35028,58850:35032,58851:35033,58852:35037,58853:35065,58854:35074,58855:35068,58856:35060,58857:35048,58858:35058,58859:35076,58860:35084,58861:35082,58862:35091,58863:35139,58864:35102,58865:35109,58866:35114,58867:35115,58868:35137,58869:35140,58870:35131,58871:35126,58872:35128,58873:35148,58874:35101,58875:35168,58876:35166,58944:35174,58945:35172,58946:35181,58947:35178,58948:35183,58949:35188,58950:35191,58951:35198,58952:35203,58953:35208,58954:35210,58955:35219,58956:35224,58957:35233,58958:35241,58959:35238,58960:35244,58961:35247,58962:35250,58963:35258,58964:35261,58965:35263,58966:35264,58967:35290,58968:35292,58969:35293,58970:35303,58971:35316,58972:35320,58973:35331,58974:35350,58975:35344,58976:35340,58977:35355,58978:35357,58979:35365,58980:35382,58981:35393,58982:35419,58983:35410,58984:35398,58985:35400,58986:35452,58987:35437,58988:35436,58989:35426,58990:35461,58991:35458,58992:35460,58993:35496,58994:35489,58995:35473,58996:35493,58997:35494,58998:35482,58999:35491,59e3:35524,59001:35533,59002:35522,59003:35546,59004:35563,59005:35571,59006:35559,59008:35556,59009:35569,59010:35604,59011:35552,59012:35554,59013:35575,59014:35550,59015:35547,59016:35596,59017:35591,59018:35610,59019:35553,59020:35606,59021:35600,59022:35607,59023:35616,59024:35635,59025:38827,59026:35622,59027:35627,59028:35646,59029:35624,59030:35649,59031:35660,59032:35663,59033:35662,59034:35657,59035:35670,59036:35675,59037:35674,59038:35691,59039:35679,59040:35692,59041:35695,59042:35700,59043:35709,59044:35712,59045:35724,59046:35726,59047:35730,59048:35731,59049:35734,59050:35737,59051:35738,59052:35898,59053:35905,59054:35903,59055:35912,59056:35916,59057:35918,59058:35920,59059:35925,59060:35938,59061:35948,59062:35960,59063:35962,59064:35970,59065:35977,59066:35973,59067:35978,59068:35981,59069:35982,59070:35988,59071:35964,59072:35992,59073:25117,59074:36013,59075:36010,59076:36029,59077:36018,59078:36019,59079:36014,59080:36022,59081:36040,59082:36033,59083:36068,59084:36067,59085:36058,59086:36093,59087:36090,59088:36091,59089:36100,59090:36101,59091:36106,59092:36103,59093:36111,59094:36109,59095:36112,59096:40782,59097:36115,59098:36045,59099:36116,59100:36118,59101:36199,59102:36205,59103:36209,59104:36211,59105:36225,59106:36249,59107:36290,59108:36286,59109:36282,59110:36303,59111:36314,59112:36310,59113:36300,59114:36315,59115:36299,59116:36330,59117:36331,59118:36319,59119:36323,59120:36348,59121:36360,59122:36361,59123:36351,59124:36381,59125:36382,59126:36368,59127:36383,59128:36418,59129:36405,59130:36400,59131:36404,59132:36426,59200:36423,59201:36425,59202:36428,59203:36432,59204:36424,59205:36441,59206:36452,59207:36448,59208:36394,59209:36451,59210:36437,59211:36470,59212:36466,59213:36476,59214:36481,59215:36487,59216:36485,59217:36484,59218:36491,59219:36490,59220:36499,59221:36497,59222:36500,59223:36505,59224:36522,59225:36513,59226:36524,59227:36528,59228:36550,59229:36529,59230:36542,59231:36549,59232:36552,59233:36555,59234:36571,59235:36579,59236:36604,59237:36603,59238:36587,59239:36606,59240:36618,59241:36613,59242:36629,59243:36626,59244:36633,59245:36627,59246:36636,59247:36639,59248:36635,59249:36620,59250:36646,59251:36659,59252:36667,59253:36665,59254:36677,59255:36674,59256:36670,59257:36684,59258:36681,59259:36678,59260:36686,59261:36695,59262:36700,59264:36706,59265:36707,59266:36708,59267:36764,59268:36767,59269:36771,59270:36781,59271:36783,59272:36791,59273:36826,59274:36837,59275:36834,59276:36842,59277:36847,59278:36999,59279:36852,59280:36869,59281:36857,59282:36858,59283:36881,59284:36885,59285:36897,59286:36877,59287:36894,59288:36886,59289:36875,59290:36903,59291:36918,59292:36917,59293:36921,59294:36856,59295:36943,59296:36944,59297:36945,59298:36946,59299:36878,59300:36937,59301:36926,59302:36950,59303:36952,59304:36958,59305:36968,59306:36975,59307:36982,59308:38568,59309:36978,59310:36994,59311:36989,59312:36993,59313:36992,59314:37002,59315:37001,59316:37007,59317:37032,59318:37039,59319:37041,59320:37045,59321:37090,59322:37092,59323:25160,59324:37083,59325:37122,59326:37138,59327:37145,59328:37170,59329:37168,59330:37194,59331:37206,59332:37208,59333:37219,59334:37221,59335:37225,59336:37235,59337:37234,59338:37259,59339:37257,59340:37250,59341:37282,59342:37291,59343:37295,59344:37290,59345:37301,59346:37300,59347:37306,59348:37312,59349:37313,59350:37321,59351:37323,59352:37328,59353:37334,59354:37343,59355:37345,59356:37339,59357:37372,59358:37365,59359:37366,59360:37406,59361:37375,59362:37396,59363:37420,59364:37397,59365:37393,59366:37470,59367:37463,59368:37445,59369:37449,59370:37476,59371:37448,59372:37525,59373:37439,59374:37451,59375:37456,59376:37532,59377:37526,59378:37523,59379:37531,59380:37466,59381:37583,59382:37561,59383:37559,59384:37609,59385:37647,59386:37626,59387:37700,59388:37678,59456:37657,59457:37666,59458:37658,59459:37667,59460:37690,59461:37685,59462:37691,59463:37724,59464:37728,59465:37756,59466:37742,59467:37718,59468:37808,59469:37804,59470:37805,59471:37780,59472:37817,59473:37846,59474:37847,59475:37864,59476:37861,59477:37848,59478:37827,59479:37853,59480:37840,59481:37832,59482:37860,59483:37914,59484:37908,59485:37907,59486:37891,59487:37895,59488:37904,59489:37942,59490:37931,59491:37941,59492:37921,59493:37946,59494:37953,59495:37970,59496:37956,59497:37979,59498:37984,59499:37986,59500:37982,59501:37994,59502:37417,59503:38e3,59504:38005,59505:38007,59506:38013,59507:37978,59508:38012,59509:38014,59510:38017,59511:38015,59512:38274,59513:38279,59514:38282,59515:38292,59516:38294,59517:38296,59518:38297,59520:38304,59521:38312,59522:38311,59523:38317,59524:38332,59525:38331,59526:38329,59527:38334,59528:38346,59529:28662,59530:38339,59531:38349,59532:38348,59533:38357,59534:38356,59535:38358,59536:38364,59537:38369,59538:38373,59539:38370,59540:38433,59541:38440,59542:38446,59543:38447,59544:38466,59545:38476,59546:38479,59547:38475,59548:38519,59549:38492,59550:38494,59551:38493,59552:38495,59553:38502,59554:38514,59555:38508,59556:38541,59557:38552,59558:38549,59559:38551,59560:38570,59561:38567,59562:38577,59563:38578,59564:38576,59565:38580,59566:38582,59567:38584,59568:38585,59569:38606,59570:38603,59571:38601,59572:38605,59573:35149,59574:38620,59575:38669,59576:38613,59577:38649,59578:38660,59579:38662,59580:38664,59581:38675,59582:38670,59583:38673,59584:38671,59585:38678,59586:38681,59587:38692,59588:38698,59589:38704,59590:38713,59591:38717,59592:38718,59593:38724,59594:38726,59595:38728,59596:38722,59597:38729,59598:38748,59599:38752,59600:38756,59601:38758,59602:38760,59603:21202,59604:38763,59605:38769,59606:38777,59607:38789,59608:38780,59609:38785,59610:38778,59611:38790,59612:38795,59613:38799,59614:38800,59615:38812,59616:38824,59617:38822,59618:38819,59619:38835,59620:38836,59621:38851,59622:38854,59623:38856,59624:38859,59625:38876,59626:38893,59627:40783,59628:38898,59629:31455,59630:38902,59631:38901,59632:38927,59633:38924,59634:38968,59635:38948,59636:38945,59637:38967,59638:38973,59639:38982,59640:38991,59641:38987,59642:39019,59643:39023,59644:39024,59712:39025,59713:39028,59714:39027,59715:39082,59716:39087,59717:39089,59718:39094,59719:39108,59720:39107,59721:39110,59722:39145,59723:39147,59724:39171,59725:39177,59726:39186,59727:39188,59728:39192,59729:39201,59730:39197,59731:39198,59732:39204,59733:39200,59734:39212,59735:39214,59736:39229,59737:39230,59738:39234,59739:39241,59740:39237,59741:39248,59742:39243,59743:39249,59744:39250,59745:39244,59746:39253,59747:39319,59748:39320,59749:39333,59750:39341,59751:39342,59752:39356,59753:39391,59754:39387,59755:39389,59756:39384,59757:39377,59758:39405,59759:39406,59760:39409,59761:39410,59762:39419,59763:39416,59764:39425,59765:39439,59766:39429,59767:39394,59768:39449,59769:39467,59770:39479,59771:39493,59772:39490,59773:39488,59774:39491,59776:39486,59777:39509,59778:39501,59779:39515,59780:39511,59781:39519,59782:39522,59783:39525,59784:39524,59785:39529,59786:39531,59787:39530,59788:39597,59789:39600,59790:39612,59791:39616,59792:39631,59793:39633,59794:39635,59795:39636,59796:39646,59797:39647,59798:39650,59799:39651,59800:39654,59801:39663,59802:39659,59803:39662,59804:39668,59805:39665,59806:39671,59807:39675,59808:39686,59809:39704,59810:39706,59811:39711,59812:39714,59813:39715,59814:39717,59815:39719,59816:39720,59817:39721,59818:39722,59819:39726,59820:39727,59821:39730,59822:39748,59823:39747,59824:39759,59825:39757,59826:39758,59827:39761,59828:39768,59829:39796,59830:39827,59831:39811,59832:39825,59833:39830,59834:39831,59835:39839,59836:39840,59837:39848,59838:39860,59839:39872,59840:39882,59841:39865,59842:39878,59843:39887,59844:39889,59845:39890,59846:39907,59847:39906,59848:39908,59849:39892,59850:39905,59851:39994,59852:39922,59853:39921,59854:39920,59855:39957,59856:39956,59857:39945,59858:39955,59859:39948,59860:39942,59861:39944,59862:39954,59863:39946,59864:39940,59865:39982,59866:39963,59867:39973,59868:39972,59869:39969,59870:39984,59871:40007,59872:39986,59873:40006,59874:39998,59875:40026,59876:40032,59877:40039,59878:40054,59879:40056,59880:40167,59881:40172,59882:40176,59883:40201,59884:40200,59885:40171,59886:40195,59887:40198,59888:40234,59889:40230,59890:40367,59891:40227,59892:40223,59893:40260,59894:40213,59895:40210,59896:40257,59897:40255,59898:40254,59899:40262,59900:40264,59968:40285,59969:40286,59970:40292,59971:40273,59972:40272,59973:40281,59974:40306,59975:40329,59976:40327,59977:40363,59978:40303,59979:40314,59980:40346,59981:40356,59982:40361,59983:40370,59984:40388,59985:40385,59986:40379,59987:40376,59988:40378,59989:40390,59990:40399,59991:40386,59992:40409,59993:40403,59994:40440,59995:40422,59996:40429,59997:40431,59998:40445,59999:40474,6e4:40475,60001:40478,60002:40565,60003:40569,60004:40573,60005:40577,60006:40584,60007:40587,60008:40588,60009:40594,60010:40597,60011:40593,60012:40605,60013:40613,60014:40617,60015:40632,60016:40618,60017:40621,60018:38753,60019:40652,60020:40654,60021:40655,60022:40656,60023:40660,60024:40668,60025:40670,60026:40669,60027:40672,60028:40677,60029:40680,60030:40687,60032:40692,60033:40694,60034:40695,60035:40697,60036:40699,60037:40700,60038:40701,60039:40711,60040:40712,60041:30391,60042:40725,60043:40737,60044:40748,60045:40766,60046:40778,60047:40786,60048:40788,60049:40803,60050:40799,60051:40800,60052:40801,60053:40806,60054:40807,60055:40812,60056:40810,60057:40823,60058:40818,60059:40822,60060:40853,60061:40860,60062:40864,60063:22575,60064:27079,60065:36953,60066:29796,60067:20956,60068:29081}},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(1),c=r(2);e.decode=function(o,e){var r=new Uint8ClampedArray(o.length);r.set(o);for(var s=new t.default(285,256,0),a=new c.default(s,r),n=new Uint8ClampedArray(e),d=!1,l=0;l<e;l++){var i=a.evaluateAt(s.exp(l+s.generatorBase));n[n.length-1-l]=i,0!==i&&(d=!0)}if(!d)return r;var B=new c.default(s,n),k=function(o,e,r,t){var c;e.degree()<r.degree()&&(e=(c=[r,e])[0],r=c[1]);for(var s=e,a=r,n=o.zero,d=o.one;a.degree()>=t/2;){var l=s,i=n;if(n=d,(s=a).isZero())return null;a=l;for(var B=o.zero,k=s.getCoefficient(s.degree()),u=o.inverse(k);a.degree()>=s.degree()&&!a.isZero();){var C=a.degree()-s.degree(),m=o.multiply(a.getCoefficient(a.degree()),u);B=B.addOrSubtract(o.buildMonomial(C,m)),a=a.addOrSubtract(s.multiplyByMonomial(C,m))}if(d=B.multiplyPoly(n).addOrSubtract(i),a.degree()>=s.degree())return null}var f=d.getCoefficient(0);if(0===f)return null;var w=o.inverse(f);return[d.multiply(w),a.multiply(w)]}(s,s.buildMonomial(e,1),B,e);if(null===k)return null;var u=function(o,e){var r=e.degree();if(1===r)return[e.getCoefficient(1)];for(var t=new Array(r),c=0,s=1;s<o.size&&c<r;s++)0===e.evaluateAt(s)&&(t[c]=o.inverse(s),c++);return c!==r?null:t}(s,k[0]);if(null==u)return null;for(var C=function(o,e,r){for(var c=r.length,s=new Array(c),a=0;a<c;a++){for(var n=o.inverse(r[a]),d=1,l=0;l<c;l++)a!==l&&(d=o.multiply(d,t.addOrSubtractGF(1,o.multiply(r[l],n))));s[a]=o.multiply(e.evaluateAt(n),o.inverse(d)),0!==o.generatorBase&&(s[a]=o.multiply(s[a],n))}return s}(s,k[1],u),m=0;m<u.length;m++){var f=r.length-1-s.log(u[m]);if(f<0)return null;r[f]=t.addOrSubtractGF(r[f],C[m])}return r}},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0}),e.VERSIONS=[{infoBits:null,versionNumber:1,alignmentPatternCenters:[],errorCorrectionLevels:[{ecCodewordsPerBlock:7,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:19}]},{ecCodewordsPerBlock:10,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:16}]},{ecCodewordsPerBlock:13,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:13}]},{ecCodewordsPerBlock:17,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:9}]}]},{infoBits:null,versionNumber:2,alignmentPatternCenters:[6,18],errorCorrectionLevels:[{ecCodewordsPerBlock:10,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:34}]},{ecCodewordsPerBlock:16,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:28}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:22}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:16}]}]},{infoBits:null,versionNumber:3,alignmentPatternCenters:[6,22],errorCorrectionLevels:[{ecCodewordsPerBlock:15,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:55}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:44}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:17}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:13}]}]},{infoBits:null,versionNumber:4,alignmentPatternCenters:[6,26],errorCorrectionLevels:[{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:80}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:32}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:24}]},{ecCodewordsPerBlock:16,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:9}]}]},{infoBits:null,versionNumber:5,alignmentPatternCenters:[6,30],errorCorrectionLevels:[{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:108}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:43}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:15},{numBlocks:2,dataCodewordsPerBlock:16}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:11},{numBlocks:2,dataCodewordsPerBlock:12}]}]},{infoBits:null,versionNumber:6,alignmentPatternCenters:[6,34],errorCorrectionLevels:[{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:68}]},{ecCodewordsPerBlock:16,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:27}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:19}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:15}]}]},{infoBits:31892,versionNumber:7,alignmentPatternCenters:[6,22,38],errorCorrectionLevels:[{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:78}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:31}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:14},{numBlocks:4,dataCodewordsPerBlock:15}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:13},{numBlocks:1,dataCodewordsPerBlock:14}]}]},{infoBits:34236,versionNumber:8,alignmentPatternCenters:[6,24,42],errorCorrectionLevels:[{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:97}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:38},{numBlocks:2,dataCodewordsPerBlock:39}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:18},{numBlocks:2,dataCodewordsPerBlock:19}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:14},{numBlocks:2,dataCodewordsPerBlock:15}]}]},{infoBits:39577,versionNumber:9,alignmentPatternCenters:[6,26,46],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:36},{numBlocks:2,dataCodewordsPerBlock:37}]},{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:16},{numBlocks:4,dataCodewordsPerBlock:17}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:12},{numBlocks:4,dataCodewordsPerBlock:13}]}]},{infoBits:42195,versionNumber:10,alignmentPatternCenters:[6,28,50],errorCorrectionLevels:[{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:68},{numBlocks:2,dataCodewordsPerBlock:69}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:43},{numBlocks:1,dataCodewordsPerBlock:44}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:19},{numBlocks:2,dataCodewordsPerBlock:20}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:15},{numBlocks:2,dataCodewordsPerBlock:16}]}]},{infoBits:48118,versionNumber:11,alignmentPatternCenters:[6,30,54],errorCorrectionLevels:[{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:81}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:50},{numBlocks:4,dataCodewordsPerBlock:51}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:22},{numBlocks:4,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:12},{numBlocks:8,dataCodewordsPerBlock:13}]}]},{infoBits:51042,versionNumber:12,alignmentPatternCenters:[6,32,58],errorCorrectionLevels:[{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:92},{numBlocks:2,dataCodewordsPerBlock:93}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:36},{numBlocks:2,dataCodewordsPerBlock:37}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:20},{numBlocks:6,dataCodewordsPerBlock:21}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:14},{numBlocks:4,dataCodewordsPerBlock:15}]}]},{infoBits:55367,versionNumber:13,alignmentPatternCenters:[6,34,62],errorCorrectionLevels:[{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:107}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:37},{numBlocks:1,dataCodewordsPerBlock:38}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:20},{numBlocks:4,dataCodewordsPerBlock:21}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:12,dataCodewordsPerBlock:11},{numBlocks:4,dataCodewordsPerBlock:12}]}]},{infoBits:58893,versionNumber:14,alignmentPatternCenters:[6,26,46,66],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:115},{numBlocks:1,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:40},{numBlocks:5,dataCodewordsPerBlock:41}]},{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:16},{numBlocks:5,dataCodewordsPerBlock:17}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:12},{numBlocks:5,dataCodewordsPerBlock:13}]}]},{infoBits:63784,versionNumber:15,alignmentPatternCenters:[6,26,48,70],errorCorrectionLevels:[{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:87},{numBlocks:1,dataCodewordsPerBlock:88}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:41},{numBlocks:5,dataCodewordsPerBlock:42}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:24},{numBlocks:7,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:12},{numBlocks:7,dataCodewordsPerBlock:13}]}]},{infoBits:68472,versionNumber:16,alignmentPatternCenters:[6,26,50,74],errorCorrectionLevels:[{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:98},{numBlocks:1,dataCodewordsPerBlock:99}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:45},{numBlocks:3,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:15,dataCodewordsPerBlock:19},{numBlocks:2,dataCodewordsPerBlock:20}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:15},{numBlocks:13,dataCodewordsPerBlock:16}]}]},{infoBits:70749,versionNumber:17,alignmentPatternCenters:[6,30,54,78],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:107},{numBlocks:5,dataCodewordsPerBlock:108}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:46},{numBlocks:1,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:22},{numBlocks:15,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:14},{numBlocks:17,dataCodewordsPerBlock:15}]}]},{infoBits:76311,versionNumber:18,alignmentPatternCenters:[6,30,56,82],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:120},{numBlocks:1,dataCodewordsPerBlock:121}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:9,dataCodewordsPerBlock:43},{numBlocks:4,dataCodewordsPerBlock:44}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:22},{numBlocks:1,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:14},{numBlocks:19,dataCodewordsPerBlock:15}]}]},{infoBits:79154,versionNumber:19,alignmentPatternCenters:[6,30,58,86],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:113},{numBlocks:4,dataCodewordsPerBlock:114}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:44},{numBlocks:11,dataCodewordsPerBlock:45}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:21},{numBlocks:4,dataCodewordsPerBlock:22}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:9,dataCodewordsPerBlock:13},{numBlocks:16,dataCodewordsPerBlock:14}]}]},{infoBits:84390,versionNumber:20,alignmentPatternCenters:[6,34,62,90],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:107},{numBlocks:5,dataCodewordsPerBlock:108}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:41},{numBlocks:13,dataCodewordsPerBlock:42}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:15,dataCodewordsPerBlock:24},{numBlocks:5,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:15,dataCodewordsPerBlock:15},{numBlocks:10,dataCodewordsPerBlock:16}]}]},{infoBits:87683,versionNumber:21,alignmentPatternCenters:[6,28,50,72,94],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:116},{numBlocks:4,dataCodewordsPerBlock:117}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:42}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:22},{numBlocks:6,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:16},{numBlocks:6,dataCodewordsPerBlock:17}]}]},{infoBits:92361,versionNumber:22,alignmentPatternCenters:[6,26,50,74,98],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:111},{numBlocks:7,dataCodewordsPerBlock:112}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:24},{numBlocks:16,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:34,dataCodewordsPerBlock:13}]}]},{infoBits:96236,versionNumber:23,alignmentPatternCenters:[6,30,54,74,102],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:121},{numBlocks:5,dataCodewordsPerBlock:122}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:47},{numBlocks:14,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:24},{numBlocks:14,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:16,dataCodewordsPerBlock:15},{numBlocks:14,dataCodewordsPerBlock:16}]}]},{infoBits:102084,versionNumber:24,alignmentPatternCenters:[6,28,54,80,106],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:117},{numBlocks:4,dataCodewordsPerBlock:118}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:45},{numBlocks:14,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:24},{numBlocks:16,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:30,dataCodewordsPerBlock:16},{numBlocks:2,dataCodewordsPerBlock:17}]}]},{infoBits:102881,versionNumber:25,alignmentPatternCenters:[6,32,58,84,110],errorCorrectionLevels:[{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:106},{numBlocks:4,dataCodewordsPerBlock:107}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:47},{numBlocks:13,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:24},{numBlocks:22,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:22,dataCodewordsPerBlock:15},{numBlocks:13,dataCodewordsPerBlock:16}]}]},{infoBits:110507,versionNumber:26,alignmentPatternCenters:[6,30,58,86,114],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:114},{numBlocks:2,dataCodewordsPerBlock:115}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:46},{numBlocks:4,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:28,dataCodewordsPerBlock:22},{numBlocks:6,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:33,dataCodewordsPerBlock:16},{numBlocks:4,dataCodewordsPerBlock:17}]}]},{infoBits:110734,versionNumber:27,alignmentPatternCenters:[6,34,62,90,118],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:122},{numBlocks:4,dataCodewordsPerBlock:123}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:22,dataCodewordsPerBlock:45},{numBlocks:3,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:23},{numBlocks:26,dataCodewordsPerBlock:24}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:12,dataCodewordsPerBlock:15},{numBlocks:28,dataCodewordsPerBlock:16}]}]},{infoBits:117786,versionNumber:28,alignmentPatternCenters:[6,26,50,74,98,122],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:117},{numBlocks:10,dataCodewordsPerBlock:118}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:45},{numBlocks:23,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:24},{numBlocks:31,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:15},{numBlocks:31,dataCodewordsPerBlock:16}]}]},{infoBits:119615,versionNumber:29,alignmentPatternCenters:[6,30,54,78,102,126],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:116},{numBlocks:7,dataCodewordsPerBlock:117}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:21,dataCodewordsPerBlock:45},{numBlocks:7,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:23},{numBlocks:37,dataCodewordsPerBlock:24}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:15},{numBlocks:26,dataCodewordsPerBlock:16}]}]},{infoBits:126325,versionNumber:30,alignmentPatternCenters:[6,26,52,78,104,130],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:115},{numBlocks:10,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:47},{numBlocks:10,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:15,dataCodewordsPerBlock:24},{numBlocks:25,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:23,dataCodewordsPerBlock:15},{numBlocks:25,dataCodewordsPerBlock:16}]}]},{infoBits:127568,versionNumber:31,alignmentPatternCenters:[6,30,56,82,108,134],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:13,dataCodewordsPerBlock:115},{numBlocks:3,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:46},{numBlocks:29,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:42,dataCodewordsPerBlock:24},{numBlocks:1,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:23,dataCodewordsPerBlock:15},{numBlocks:28,dataCodewordsPerBlock:16}]}]},{infoBits:133589,versionNumber:32,alignmentPatternCenters:[6,34,60,86,112,138],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:115}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:46},{numBlocks:23,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:24},{numBlocks:35,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:15},{numBlocks:35,dataCodewordsPerBlock:16}]}]},{infoBits:136944,versionNumber:33,alignmentPatternCenters:[6,30,58,86,114,142],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:115},{numBlocks:1,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:14,dataCodewordsPerBlock:46},{numBlocks:21,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:29,dataCodewordsPerBlock:24},{numBlocks:19,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:15},{numBlocks:46,dataCodewordsPerBlock:16}]}]},{infoBits:141498,versionNumber:34,alignmentPatternCenters:[6,34,62,90,118,146],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:13,dataCodewordsPerBlock:115},{numBlocks:6,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:14,dataCodewordsPerBlock:46},{numBlocks:23,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:44,dataCodewordsPerBlock:24},{numBlocks:7,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:59,dataCodewordsPerBlock:16},{numBlocks:1,dataCodewordsPerBlock:17}]}]},{infoBits:145311,versionNumber:35,alignmentPatternCenters:[6,30,54,78,102,126,150],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:12,dataCodewordsPerBlock:121},{numBlocks:7,dataCodewordsPerBlock:122}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:12,dataCodewordsPerBlock:47},{numBlocks:26,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:39,dataCodewordsPerBlock:24},{numBlocks:14,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:22,dataCodewordsPerBlock:15},{numBlocks:41,dataCodewordsPerBlock:16}]}]},{infoBits:150283,versionNumber:36,alignmentPatternCenters:[6,24,50,76,102,128,154],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:121},{numBlocks:14,dataCodewordsPerBlock:122}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:47},{numBlocks:34,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:46,dataCodewordsPerBlock:24},{numBlocks:10,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:15},{numBlocks:64,dataCodewordsPerBlock:16}]}]},{infoBits:152622,versionNumber:37,alignmentPatternCenters:[6,28,54,80,106,132,158],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:122},{numBlocks:4,dataCodewordsPerBlock:123}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:29,dataCodewordsPerBlock:46},{numBlocks:14,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:49,dataCodewordsPerBlock:24},{numBlocks:10,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:24,dataCodewordsPerBlock:15},{numBlocks:46,dataCodewordsPerBlock:16}]}]},{infoBits:158308,versionNumber:38,alignmentPatternCenters:[6,32,58,84,110,136,162],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:122},{numBlocks:18,dataCodewordsPerBlock:123}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:13,dataCodewordsPerBlock:46},{numBlocks:32,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:48,dataCodewordsPerBlock:24},{numBlocks:14,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:42,dataCodewordsPerBlock:15},{numBlocks:32,dataCodewordsPerBlock:16}]}]},{infoBits:161089,versionNumber:39,alignmentPatternCenters:[6,26,54,82,110,138,166],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:20,dataCodewordsPerBlock:117},{numBlocks:4,dataCodewordsPerBlock:118}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:40,dataCodewordsPerBlock:47},{numBlocks:7,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:43,dataCodewordsPerBlock:24},{numBlocks:22,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:15},{numBlocks:67,dataCodewordsPerBlock:16}]}]},{infoBits:167017,versionNumber:40,alignmentPatternCenters:[6,30,58,86,114,142,170],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:118},{numBlocks:6,dataCodewordsPerBlock:119}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:18,dataCodewordsPerBlock:47},{numBlocks:31,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:34,dataCodewordsPerBlock:24},{numBlocks:34,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:20,dataCodewordsPerBlock:15},{numBlocks:61,dataCodewordsPerBlock:16}]}]}]},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(0);function c(o,e,r,t){var c=o.x-e.x+r.x-t.x,s=o.y-e.y+r.y-t.y;if(0===c&&0===s)return{a11:e.x-o.x,a12:e.y-o.y,a13:0,a21:r.x-e.x,a22:r.y-e.y,a23:0,a31:o.x,a32:o.y,a33:1};var a=e.x-r.x,n=t.x-r.x,d=e.y-r.y,l=t.y-r.y,i=a*l-n*d,B=(c*l-n*s)/i,k=(a*s-c*d)/i;return{a11:e.x-o.x+B*e.x,a12:e.y-o.y+B*e.y,a13:B,a21:t.x-o.x+k*t.x,a22:t.y-o.y+k*t.y,a23:k,a31:o.x,a32:o.y,a33:1}}e.extract=function(o,e){for(var r,s,a=function(o,e,r,t){var s=c(o,e,r,t);return{a11:s.a22*s.a33-s.a23*s.a32,a12:s.a13*s.a32-s.a12*s.a33,a13:s.a12*s.a23-s.a13*s.a22,a21:s.a23*s.a31-s.a21*s.a33,a22:s.a11*s.a33-s.a13*s.a31,a23:s.a13*s.a21-s.a11*s.a23,a31:s.a21*s.a32-s.a22*s.a31,a32:s.a12*s.a31-s.a11*s.a32,a33:s.a11*s.a22-s.a12*s.a21}}({x:3.5,y:3.5},{x:e.dimension-3.5,y:3.5},{x:e.dimension-6.5,y:e.dimension-6.5},{x:3.5,y:e.dimension-3.5}),n=c(e.topLeft,e.topRight,e.alignmentPattern,e.bottomLeft),d=(s=a,{a11:(r=n).a11*s.a11+r.a21*s.a12+r.a31*s.a13,a12:r.a12*s.a11+r.a22*s.a12+r.a32*s.a13,a13:r.a13*s.a11+r.a23*s.a12+r.a33*s.a13,a21:r.a11*s.a21+r.a21*s.a22+r.a31*s.a23,a22:r.a12*s.a21+r.a22*s.a22+r.a32*s.a23,a23:r.a13*s.a21+r.a23*s.a22+r.a33*s.a23,a31:r.a11*s.a31+r.a21*s.a32+r.a31*s.a33,a32:r.a12*s.a31+r.a22*s.a32+r.a32*s.a33,a33:r.a13*s.a31+r.a23*s.a32+r.a33*s.a33}),l=t.BitMatrix.createEmpty(e.dimension,e.dimension),i=function(o,e){var r=d.a13*o+d.a23*e+d.a33;return{x:(d.a11*o+d.a21*e+d.a31)/r,y:(d.a12*o+d.a22*e+d.a32)/r}},B=0;B<e.dimension;B++)for(var k=0;k<e.dimension;k++){var u=i(k+.5,B+.5);l.set(k,B,o.get(Math.floor(u.x),Math.floor(u.y)))}return{matrix:l,mappingFunction:i}}},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=function(o,e){return Math.sqrt(Math.pow(e.x-o.x,2)+Math.pow(e.y-o.y,2))};function c(o){return o.reduce((function(o,e){return o+e}))}function s(o,e,r,c){var s,a,n,d,l=[{x:Math.floor(o.x),y:Math.floor(o.y)}],i=Math.abs(e.y-o.y)>Math.abs(e.x-o.x);i?(s=Math.floor(o.y),a=Math.floor(o.x),n=Math.floor(e.y),d=Math.floor(e.x)):(s=Math.floor(o.x),a=Math.floor(o.y),n=Math.floor(e.x),d=Math.floor(e.y));for(var B=Math.abs(n-s),k=Math.abs(d-a),u=Math.floor(-B/2),C=s<n?1:-1,m=a<d?1:-1,f=!0,w=s,P=a;w!==n+C;w+=C){var v=i?P:w,h=i?w:P;if(r.get(v,h)!==f&&(f=!f,l.push({x:v,y:h}),l.length===c+1))break;if((u+=k)>0){if(P===d)break;P+=m,u-=B}}for(var y=[],p=0;p<c;p++)l[p]&&l[p+1]?y.push(t(l[p],l[p+1])):y.push(0);return y}function a(o,e,r,t){var c,a=e.y-o.y,n=e.x-o.x,d=s(o,e,r,Math.ceil(t/2)),l=s(o,{x:o.x-n,y:o.y-a},r,Math.ceil(t/2)),i=d.shift()+l.shift()-1;return(c=l.concat(i)).concat.apply(c,d)}function n(o,e){var r=c(o)/c(e),t=0;return e.forEach((function(e,c){t+=Math.pow(o[c]-e*r,2)})),{averageSize:r,error:t}}function d(o,e,r){try{var t=a(o,{x:-1,y:o.y},r,e.length),c=a(o,{x:o.x,y:-1},r,e.length),s=a(o,{x:Math.max(0,o.x-o.y)-1,y:Math.max(0,o.y-o.x)-1},r,e.length),d=a(o,{x:Math.min(r.width,o.x+o.y)+1,y:Math.min(r.height,o.y+o.x)+1},r,e.length),l=n(t,e),i=n(c,e),B=n(s,e),k=n(d,e),u=Math.sqrt(l.error*l.error+i.error*i.error+B.error*B.error+k.error*k.error),C=(l.averageSize+i.averageSize+B.averageSize+k.averageSize)/4;return u+(Math.pow(l.averageSize-C,2)+Math.pow(i.averageSize-C,2)+Math.pow(B.averageSize-C,2)+Math.pow(k.averageSize-C,2))/C}catch(o){return 1/0}}function l(o,e){for(var r=Math.round(e.x);o.get(r,Math.round(e.y));)r--;for(var t=Math.round(e.x);o.get(t,Math.round(e.y));)t++;for(var c=(r+t)/2,s=Math.round(e.y);o.get(Math.round(c),s);)s--;for(var a=Math.round(e.y);o.get(Math.round(c),a);)a++;return{x:c,y:(s+a)/2}}function i(o,e,r,s,n){var l,i,B;try{l=function(o,e,r,s){var n=(c(a(o,r,s,5))/7+c(a(o,e,s,5))/7+c(a(r,o,s,5))/7+c(a(e,o,s,5))/7)/4;if(n<1)throw new Error("Invalid module size");var d=Math.round(t(o,e)/n),l=Math.round(t(o,r)/n),i=Math.floor((d+l)/2)+7;switch(i%4){case 0:i++;break;case 2:i--}return{dimension:i,moduleSize:n}}(s,r,n,o),i=l.dimension,B=l.moduleSize}catch(o){return null}var k=r.x-s.x+n.x,u=r.y-s.y+n.y,C=(t(s,n)+t(s,r))/2/B,m=1-3/C,f={x:s.x+m*(k-s.x),y:s.y+m*(u-s.y)},w=e.map((function(e){var r=(e.top.startX+e.top.endX+e.bottom.startX+e.bottom.endX)/4,s=(e.top.y+e.bottom.y+1)/2;if(o.get(Math.floor(r),Math.floor(s))){var a=[e.top.endX-e.top.startX,e.bottom.endX-e.bottom.startX,e.bottom.y-e.top.y+1];c(a);return{x:r,y:s,score:d({x:Math.floor(r),y:Math.floor(s)},[1,1,1],o)+t({x:r,y:s},f)}}})).filter((function(o){return!!o})).sort((function(o,e){return o.score-e.score}));return{alignmentPattern:C>=15&&w.length?w[0]:f,dimension:i}}e.locate=function(o){for(var e=[],r=[],s=[],a=[],n=function(t){for(var n=0,d=!1,l=[0,0,0,0,0],i=function(e){var s=o.get(e,t);if(s===d)n++;else{l=[l[1],l[2],l[3],l[4],n],n=1,d=s;var i=c(l)/7,B=Math.abs(l[0]-i)<i&&Math.abs(l[1]-i)<i&&Math.abs(l[2]-3*i)<3*i&&Math.abs(l[3]-i)<i&&Math.abs(l[4]-i)<i&&!s,k=c(l.slice(-3))/3,u=Math.abs(l[2]-k)<k&&Math.abs(l[3]-k)<k&&Math.abs(l[4]-k)<k&&s;if(B){var C=e-l[3]-l[4],m=C-l[2],f={startX:m,endX:C,y:t};(w=r.filter((function(o){return m>=o.bottom.startX&&m<=o.bottom.endX||C>=o.bottom.startX&&m<=o.bottom.endX||m<=o.bottom.startX&&C>=o.bottom.endX&&l[2]/(o.bottom.endX-o.bottom.startX)<1.5&&l[2]/(o.bottom.endX-o.bottom.startX)>.5}))).length>0?w[0].bottom=f:r.push({top:f,bottom:f})}if(u){var w,P=e-l[4],v=P-l[3];f={startX:v,y:t,endX:P};(w=a.filter((function(o){return v>=o.bottom.startX&&v<=o.bottom.endX||P>=o.bottom.startX&&v<=o.bottom.endX||v<=o.bottom.startX&&P>=o.bottom.endX&&l[2]/(o.bottom.endX-o.bottom.startX)<1.5&&l[2]/(o.bottom.endX-o.bottom.startX)>.5}))).length>0?w[0].bottom=f:a.push({top:f,bottom:f})}}},B=-1;B<=o.width;B++)i(B);e.push.apply(e,r.filter((function(o){return o.bottom.y!==t&&o.bottom.y-o.top.y>=2}))),r=r.filter((function(o){return o.bottom.y===t})),s.push.apply(s,a.filter((function(o){return o.bottom.y!==t}))),a=a.filter((function(o){return o.bottom.y===t}))},B=0;B<=o.height;B++)n(B);e.push.apply(e,r.filter((function(o){return o.bottom.y-o.top.y>=2}))),s.push.apply(s,a);var k=e.filter((function(o){return o.bottom.y-o.top.y>=2})).map((function(e){var r=(e.top.startX+e.top.endX+e.bottom.startX+e.bottom.endX)/4,t=(e.top.y+e.bottom.y+1)/2;if(o.get(Math.round(r),Math.round(t))){var s=[e.top.endX-e.top.startX,e.bottom.endX-e.bottom.startX,e.bottom.y-e.top.y+1],a=c(s)/s.length;return{score:d({x:Math.round(r),y:Math.round(t)},[1,1,3,1,1],o),x:r,y:t,size:a}}})).filter((function(o){return!!o})).sort((function(o,e){return o.score-e.score})).map((function(o,e,r){if(e>4)return null;var t=r.filter((function(o,r){return e!==r})).map((function(e){return{x:e.x,y:e.y,score:e.score+Math.pow(e.size-o.size,2)/o.size,size:e.size}})).sort((function(o,e){return o.score-e.score}));if(t.length<2)return null;var c=o.score+t[0].score+t[1].score;return{points:[o].concat(t.slice(0,2)),score:c}})).filter((function(o){return!!o})).sort((function(o,e){return o.score-e.score}));if(0===k.length)return null;var u=function(o,e,r){var c,s,a,n,d,l,i,B=t(o,e),k=t(e,r),u=t(o,r);return k>=B&&k>=u?(d=(c=[e,o,r])[0],l=c[1],i=c[2]):u>=k&&u>=B?(d=(s=[o,e,r])[0],l=s[1],i=s[2]):(d=(a=[o,r,e])[0],l=a[1],i=a[2]),(i.x-l.x)*(d.y-l.y)-(i.y-l.y)*(d.x-l.x)<0&&(d=(n=[i,d])[0],i=n[1]),{bottomLeft:d,topLeft:l,topRight:i}}(k[0].points[0],k[0].points[1],k[0].points[2]),C=u.topRight,m=u.topLeft,f=u.bottomLeft,w=i(o,s,C,m,f),P=[];w&&P.push({alignmentPattern:{x:w.alignmentPattern.x,y:w.alignmentPattern.y},bottomLeft:{x:f.x,y:f.y},dimension:w.dimension,topLeft:{x:m.x,y:m.y},topRight:{x:C.x,y:C.y}});var v=l(o,C),h=l(o,m),y=l(o,f),p=i(o,s,v,h,y);return p&&P.push({alignmentPattern:{x:p.alignmentPattern.x,y:p.alignmentPattern.y},bottomLeft:{x:y.x,y:y.y},topLeft:{x:h.x,y:h.y},topRight:{x:v.x,y:v.y},dimension:p.dimension}),0===P.length?null:P}}]).default}));
    })(mod, mod.exports);
    window.__sxJsQR = typeof mod.exports === "function" ? mod.exports : window.jsQR;
    return window.__sxJsQR;
  }

  function loadZBar() {
    if (window.__sxZbarScanner) return Promise.resolve(window.__sxZbarScanner);
    if (window.__sxZbarPromise) return window.__sxZbarPromise;
    window.__sxZbarPromise = new Promise(function (resolve) {
      function initZbar() {
        try {
          if (!window.zbarWasm || !window.zbarWasm.ZBarScanner) { resolve(null); return; }
          window.zbarWasm.ZBarScanner.create().then(function (sc) {
            var ST = window.zbarWasm.ZBarSymbolType;
            var CT = window.zbarWasm.ZBarConfigType;
            sc.setConfig(ST.ZBAR_NONE, CT.ZBAR_CFG_ENABLE, 0);
            sc.setConfig(ST.ZBAR_QRCODE, CT.ZBAR_CFG_ENABLE, 1);
            sc.setConfig(ST.ZBAR_CODE128, CT.ZBAR_CFG_ENABLE, 1);
            sc.setConfig(ST.ZBAR_CODE39, CT.ZBAR_CFG_ENABLE, 1);
            sc.setConfig(ST.ZBAR_CODE93, CT.ZBAR_CFG_ENABLE, 1);
            sc.setConfig(ST.ZBAR_QRCODE, CT.ZBAR_CFG_TEST_INVERTED, 1);
            sc.setConfig(ST.ZBAR_CODE128, CT.ZBAR_CFG_TEST_INVERTED, 1);
            sc.setConfig(ST.ZBAR_CODE39, CT.ZBAR_CFG_TEST_INVERTED, 1);
            window.__sxZbarScanner = sc;
            resolve(sc);
          }).catch(function () { resolve(null); });
        } catch (_) { resolve(null); }
      }
      if (window.zbarWasm && window.zbarWasm.ZBarScanner) { initZbar(); return; }
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@undecaf/zbar-wasm@0.11.0/dist/inlined/index.js';
      s.async = true;
      s.onload = initZbar;
      s.onerror = function () { resolve(null); };
      (document.head || document.documentElement).appendChild(s);
    });
    return window.__sxZbarPromise;
  }

  function openCamera(onCode) {
    var stream = null, timer = null, active = true, tickBusy = false, frameIdx = 0;
    var ov = document.createElement("div");
    ov.className = "xcam";
    ov.innerHTML = "<strong style=\"font-size:15px;margin-bottom:8px;color:#fff;\">Scanner Rápido (QR / Código de Barras)</strong>"
      + "<div style=\"position:relative;width:100%;max-width:400px;height:48vh;min-height:260px;max-height:380px;flex-shrink:0;border-radius:10px;overflow:hidden;background:#000;border:1px solid rgba(255,255,255,.18);\">"
      + "<video id=\"sx-vid\" autoplay playsinline webkit-playsinline muted style=\"position:absolute;inset:0;width:100%;height:100%;max-width:none;border:0;border-radius:0;background:#000;object-fit:cover;display:block;\"></video>"
      + "<div style=\"position:absolute;left:7%;right:7%;top:50%;height:140px;transform:translateY(-50%);border:2.5px solid #E03E23;border-radius:8px;box-shadow:0 0 0 9999px rgba(0,0,0,.38);pointer-events:none;\"></div>"
      + "</div>"
      + "<div id=\"cam-st\" style=\"font-size:12px;color:#e2e8f0;margin:10px 0 8px;text-align:center;max-width:320px;\">Iniciando motor de alta precisão...</div>"
      + "<div style=\"display:flex;gap:10px;flex-wrap:wrap;justify-content:center;\">"
      + "<label for=\"sx-qr-file\" class=\"xb xbo\" style=\"cursor:pointer;\">Foto do Código<input id=\"sx-qr-file\" type=\"file\" accept=\"image/*\" capture=\"environment\" style=\"display:none;\"></label>"
      + "<button class=\"xb\" id=\"cam-cls\" style=\"background:rgba(255,255,255,.16);color:#fff;border:1px solid rgba(255,255,255,.28);\">Fechar</button>"
      + "</div>";
    document.body.appendChild(ov);

    function stop() {
      active = false;
      if (timer) { clearTimeout(timer); timer = null; }
      if (stream) { try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {} }
      ov.remove();
      window.__sxCamStop = null;
    }
    window.__sxCamStop = stop;
    ov.querySelector("#cam-cls").onclick = stop;

    var stMsg = ov.querySelector("#cam-st");
    var cv = document.createElement("canvas");
    var ctx = cv.getContext("2d", { willReadFrequently: true });
    var qrFn = null;
    try { qrFn = getJsQR(); } catch (err) { qrFn = null; }
    var zScanner = null;
    var lastCandidate = "";
    var lastCandidateCount = 0;

    loadZBar().then(function (sc) {
      zScanner = sc;
      if (active && stMsg && sc) {
        stMsg.textContent = "Aponte para o QR Code ou Código de Barras (BR / SPXBR)...";
      }
    });

    function extractCode(raw) {
      var val = String(raw || "").trim().toUpperCase().replace(/\s+/g, "");
      if (!val) return "";
      var exact = val.match(/((?:SPX)?BR[A-Z0-9]{13})/);
      if (exact) return exact[1];
      var m = val.match(/((?:SPX)?BR[A-Z0-9]{8,}|AT[0-9A-Z]{8,})/);
      return m ? m[1] : val;
    }

    function isPrioritySpx(code) {
      return /^(?:SPX)?BR[A-Z0-9]{13}$/.test(code);
    }

    function finishWith(raw, instant) {
      var val = extractCode(raw);
      if (!val || !active) return false;
      // Códigos exatos BR+13 ou SPXBR+13 confirmam instantaneamente
      if (!instant && !isPrioritySpx(val)) {
        if (val === lastCandidate) {
          lastCandidateCount++;
        } else {
          lastCandidate = val;
          lastCandidateCount = 1;
        }
        if (lastCandidateCount < 2) return false;
      }
      try { if (navigator.vibrate) navigator.vibrate(40); } catch (_) {}
      stop();
      onCode(val);
      return true;
    }

    function captureToCanvas(srcEl, sw, sh, mode) {
      if (!ctx || !sw || !sh) return null;
      var sx = 0, sy = 0, cw = sw, ch = sh, maxD = 1024;
      if (mode === "wide") {
        cw = Math.round(sw * 0.9);
        ch = Math.round(sh * 0.42);
        sx = Math.round((sw - cw) / 2);
        sy = Math.round((sh - ch) / 2);
        maxD = 1100;
      } else if (mode === "center") {
        var side = Math.round(Math.min(sw, sh) * 0.65);
        cw = side; ch = side;
        sx = Math.round((sw - side) / 2);
        sy = Math.round((sh - side) / 2);
        maxD = 720;
      }
      var scale = Math.min(1, maxD / Math.max(cw, ch));
      var w = Math.max(1, Math.round(cw * scale));
      var h = Math.max(1, Math.round(ch * scale));
      cv.width = w; cv.height = h;
      ctx.drawImage(srcEl, sx, sy, cw, ch, 0, 0, w, h);
      return ctx.getImageData(0, 0, w, h);
    }

    function pickBestHit(list) {
      if (!list || !list.length) return "";
      var best = "";
      for (var i = 0; i < list.length; i++) {
        var txt = extractCode(list[i]);
        if (!txt) continue;
        if (isPrioritySpx(txt)) return txt;
        if (!best) best = txt;
      }
      return best;
    }

    function decodeWithJsQR(imgData) {
      if (!qrFn || !imgData) return "";
      var r = qrFn(imgData.data, imgData.width, imgData.height, { inversionAttempts: "attemptBoth" });
      return (r && r.data) ? r.data : "";
    }

    function decodeWithZBar(imgData) {
      if (!zScanner || !window.zbarWasm || !imgData) return Promise.resolve("");
      return window.zbarWasm.scanImageData(imgData, zScanner).then(function (syms) {
        if (!syms || !syms.length) return "";
        var vals = [];
        for (var i = 0; i < syms.length; i++) {
          try { vals.push(syms[i].decode()); } catch (_) {}
        }
        return pickBestHit(vals);
      }).catch(function () { return ""; });
    }

    var fileInput = ov.querySelector("#sx-qr-file");
    fileInput.onchange = function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      stMsg.textContent = "Lendo código da foto...";
      var imgUrl = URL.createObjectURL(f);
      var im = new Image();
      im.onload = function () {
        URL.revokeObjectURL(imgUrl);
        var sw = im.naturalWidth || im.width;
        var sh = im.naturalHeight || im.height;
        var fullData = captureToCanvas(im, sw, sh, "full");
        var qrHit = decodeWithJsQR(fullData);
        if (qrHit && finishWith(qrHit, true)) return;
        loadZBar().then(function (sc) {
          zScanner = sc;
          return decodeWithZBar(fullData);
        }).then(function (zHit) {
          if (zHit && finishWith(zHit, true)) return;
          var wideData = captureToCanvas(im, sw, sh, "wide");
          return decodeWithZBar(wideData);
        }).then(function (zHit2) {
          if (zHit2 && finishWith(zHit2, true)) return;
          if (typeof window.BarcodeDetector !== "undefined") {
            try {
              new window.BarcodeDetector({ formats: ["qr_code", "code_128", "code_39", "code_93", "ean_13"] }).detect(im).then(function (cs) {
                var hit = cs && cs.length ? pickBestHit(cs.map(function (c) { return c.rawValue; })) : "";
                if (hit && finishWith(hit, true)) return;
                stMsg.textContent = "Nenhum código encontrado na foto. Tente aproximar.";
              }).catch(function () { stMsg.textContent = "Nenhum código encontrado na foto. Tente aproximar."; });
              return;
            } catch (_) {}
          }
          stMsg.textContent = "Nenhum código encontrado na foto. Tente aproximar.";
        });
      };
      im.onerror = function () {
        URL.revokeObjectURL(imgUrl);
        stMsg.textContent = "Erro ao abrir imagem.";
      };
      im.src = imgUrl;
    };

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      stMsg.textContent = "Câmera ao vivo indisponível. Use Foto do Código.";
      return;
    }

    function openStream() {
      return navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          advanced: [{ focusMode: "continuous" }]
        },
        audio: false
      }).catch(function () {
        return navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false
        });
      }).catch(function () {
        return navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      }).catch(function () {
        return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      });
    }

    openStream().then(function (s) {
      if (!active) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
      stream = s;
      var v = ov.querySelector("#sx-vid");
      v.muted = true;
      v.playsInline = true;
      v.autoplay = true;
      v.setAttribute("playsinline", "true");
      v.setAttribute("webkit-playsinline", "true");
      v.setAttribute("muted", "true");
      v.srcObject = s;
      var playRes = v.play ? v.play() : null;
      if (playRes && playRes.catch) playRes.catch(function () {});

      var bd = null;
      if (typeof window.BarcodeDetector !== "undefined") {
        try { bd = new window.BarcodeDetector({ formats: ["qr_code", "code_128", "code_39", "code_93", "ean_13"] }); } catch (_) { bd = null; }
      }
      stMsg.textContent = "Aponte para o QR Code ou Código de Barras (BR / SPXBR)...";

      function schedule() {
        if (active) timer = setTimeout(tick, 70);
      }

      function tick() {
        if (!active) return;
        if (tickBusy || v.readyState < 2 || !v.videoWidth || !v.videoHeight) {
          schedule();
          return;
        }
        tickBusy = true;
        frameIdx++;
        var mode = (frameIdx % 3 === 0) ? "full" : ((frameIdx % 3 === 1) ? "wide" : "center");
        var imgData = null;
        try {
          imgData = captureToCanvas(v, v.videoWidth, v.videoHeight, mode);
        } catch (_) {}

        // 1. ZBar WASM (ultra rápido e preciso para Code 128 + QR no iPhone/Safari)
        var p = zScanner ? decodeWithZBar(imgData) : Promise.resolve("");
        p.then(function (zHit) {
          if (!active) return true;
          if (zHit && finishWith(zHit, false)) return true;

          // 2. Fallback síncrono jsQR para QR Code
          var qHit = decodeWithJsQR(imgData);
          if (qHit && finishWith(qHit, false)) return true;

          // 3. BarcodeDetector nativo (Android/Chrome)
          if (bd) {
            return bd.detect(v).then(function (codes) {
              if (!active) return true;
              var hit = codes && codes.length ? pickBestHit(codes.map(function (c) { return c.rawValue; })) : "";
              return !!(hit && finishWith(hit, false));
            }).catch(function () { return false; });
          }
          return false;
        }).then(function (done) {
          tickBusy = false;
          if (!done) schedule();
        }).catch(function () {
          tickBusy = false;
          schedule();
        });
      }
      schedule();
    }).catch(function (e) {
      stMsg.textContent = "Câmera bloqueada (" + (e && e.message ? e.message : "erro") + "). Use Foto do Código.";
    });
  }

  var PARCEL_CATS = {
    super_expedite: {
      label: 'SUPER EXPEDITE',
      short: 'Super Exp',
      bg: '#FFF1F2', fg: '#BE123C', bd: '#FDA4AF', solid: '#BE123C',
      // 3 bips rapidos agudos ascendentes (prioridade maxima)
      notes: [[1046, 0.08, 'triangle', 0, 0.30], [1397, 0.08, 'triangle', 0.09, 0.32], [2093, 0.16, 'triangle', 0.18, 0.36]],
      vib: [45, 30, 45, 30, 100]
    },
    expedite: {
      label: 'DELIVERY EXPEDITE',
      short: 'Expedite',
      bg: '#FFFBEB', fg: '#B45309', bd: '#FCD34D', solid: '#D97706',
      // 2 bips ascendentes de prioridade
      notes: [[1318, 0.09, 'triangle', 0, 0.28], [1760, 0.15, 'triangle', 0.11, 0.32]],
      vib: [50, 35, 80]
    },
    return: {
      label: 'RETURN',
      short: 'Return',
      bg: '#EFF6FF', fg: '#1D4ED8', bd: '#93C5FD', solid: '#1D4ED8',
      // 2 tons descendentes (retorno)
      notes: [[988, 0.11, 'triangle', 0, 0.28], [659, 0.17, 'triangle', 0.13, 0.30]],
      vib: [70, 45, 70]
    },
    exception: {
      label: 'EXCEPTION',
      short: 'Exception',
      bg: '#FEF2F2', fg: '#B91C1C', bd: '#FCA5A5', solid: '#DC2626',
      // 2 buzz graves de alerta (excecao)
      notes: [[300, 0.13, 'sawtooth', 0, 0.20], [220, 0.20, 'sawtooth', 0.16, 0.22]],
      vib: [110, 50, 110]
    },
    missort: {
      label: 'MISSORTING',
      short: 'Missort',
      bg: '#F5F3FF', fg: '#6D28D9', bd: '#C4B5FD', solid: '#6D28D9',
      // Alternado agudo-grave-agudo (rota errada)
      notes: [[1175, 0.08, 'square', 0, 0.16], [698, 0.09, 'square', 0.09, 0.16], [1175, 0.12, 'square', 0.19, 0.18]],
      vib: [55, 30, 55, 30, 55]
    },
    liquidate: {
      label: 'LIQUIDATE',
      short: 'Liquidate',
      bg: '#FFF7ED', fg: '#C2410C', bd: '#FDBA74', solid: '#C2410C',
      // 3 alertas curtos staccato (liquidacao)
      notes: [[440, 0.08, 'sawtooth', 0, 0.18], [440, 0.08, 'sawtooth', 0.11, 0.18], [330, 0.19, 'sawtooth', 0.22, 0.22]],
      vib: [75, 35, 75, 35, 130]
    },
    delivery: {
      label: 'BACKLOG / DELIVERY',
      short: 'Delivery',
      bg: '#ECFDF5', fg: '#047857', bd: '#A7F3D0', solid: '#059669',
      // Bip classico de leitor de codigo de barras (curto e agudo)
      notes: [[1760, 0.085, 'sine', 0, 0.30]],
      vib: [40]
    },
    error: {
      label: 'ERRO',
      short: 'Erro',
      bg: '#FEF2F2', fg: '#991B1B', bd: '#EF4444', solid: '#991B1B',
      // Buzz grave longo de erro
      notes: [[180, 0.16, 'sawtooth', 0, 0.22], [140, 0.22, 'sawtooth', 0.15, 0.22]],
      vib: [220]
    }
  };

  var __psAudioCtx = null;
  var __psAudioWarmed = false;
  var __psAudioBus = null;
  function unlockParcelAudio() {
    try {
      if (navigator.audioSession && navigator.audioSession.type !== 'playback') {
        try { navigator.audioSession.type = 'playback'; } catch (_) {}
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!__psAudioCtx) {
        __psAudioCtx = new AC();
        var comp = __psAudioCtx.createDynamicsCompressor ? __psAudioCtx.createDynamicsCompressor() : null;
        var master = __psAudioCtx.createGain();
        master.gain.value = 3.2;
        if (comp) {
          comp.threshold.value = -10;
          comp.knee.value = 6;
          comp.ratio.value = 12;
          comp.attack.value = 0.002;
          comp.release.value = 0.08;
          master.connect(comp);
          comp.connect(__psAudioCtx.destination);
        } else {
          master.connect(__psAudioCtx.destination);
        }
        __psAudioBus = master;
      }
      if (__psAudioCtx.state === 'suspended') __psAudioCtx.resume().catch(function () {});
      if (!__psAudioWarmed && __psAudioCtx.state === 'running') {
        var b = __psAudioCtx.createBuffer(1, 1, 22050);
        var src = __psAudioCtx.createBufferSource();
        src.buffer = b;
        src.connect(__psAudioCtx.destination);
        src.start(0);
        __psAudioWarmed = true;
      }
      return __psAudioCtx;
    } catch (_) { return null; }
  }

  function isNativeIosApp() {
    try {
      return !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.spxHaptic);
    } catch (_) { return false; }
  }

  function triggerNativeHaptic(kind) {
    try {
      if (isNativeIosApp()) {
        window.webkit.messageHandlers.spxHaptic.postMessage(String(kind || 'delivery'));
        return true;
      }
    } catch (_) {}
    return false;
  }

  function playParcelTone(catKey) {
    var cat = PARCEL_CATS[catKey] || PARCEL_CATS.delivery;
    if (!triggerNativeHaptic(catKey)) {
      try { if (navigator.vibrate && cat.vib) navigator.vibrate(cat.vib); } catch (_) {}
    }
    if (!S.psSound) return;
    try {
      var ctx = unlockParcelAudio();
      if (!ctx) return;
      var dest = __psAudioBus || ctx.destination;
      var t0 = ctx.currentTime + 0.01;
      (cat.notes || []).forEach(function (n) {
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = n[2] || 'sine';
        osc.frequency.setValueAtTime(n[0], t0 + n[3]);
        var baseVol = n[4] != null ? n[4] : ((n[2] === 'sawtooth' || n[2] === 'square') ? 0.25 : 0.35);
        var vol = Math.min(0.95, baseVol * 2.1);
        g.gain.setValueAtTime(0.0001, t0 + n[3]);
        g.gain.exponentialRampToValueAtTime(vol, t0 + n[3] + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[3] + n[1]);
        osc.connect(g);
        g.connect(dest);
        osc.start(t0 + n[3]);
        osc.stop(t0 + n[3] + n[1] + 0.025);
      });
    } catch (_) {}
  }

  function classifyParcelScan(res, fallbackItem) {
    var d = res || fallbackItem || {};
    var msg = String(d.scan_msg || d.next_step_action || '').trim();
    var low = msg.toLowerCase();
    var exp = Number(d.expedite_tag || 0);
    var act = Number(d.next_step_action_int || 0);

    if (low.indexOf('liquidat') >= 0 || low.indexOf('dispos') >= 0 || act === 5 || act === 6 && low.indexOf('liquid') >= 0) return 'liquidate';
    if (low.indexOf('missort') >= 0 || low.indexOf('misplac') >= 0 || low.indexOf('wrong') >= 0 || low.indexOf('rerout') >= 0 || act === 4) return 'missort';
    if (low.indexOf('exception') >= 0 || low.indexOf('damage') >= 0 || low.indexOf('lost') >= 0 || low.indexOf('on hold') >= 0 || low.indexOf('onhold') >= 0 || low.indexOf('eha') >= 0 || low.indexOf('eah') >= 0 || low.indexOf('intercept') >= 0 || act === 3) return 'exception';
    if (low.indexOf('super expedite') >= 0 || low.indexOf('super_expedite') >= 0 || exp === 3) return 'super_expedite';
    if (low.indexOf('return') >= 0 || act === 2) return 'return';
    if (low.indexOf('expedite') >= 0 || exp === 2) return 'expedite';
    return 'delivery';
  }

  function parcelTaskSt(st) {
    var n = Number(st);
    if (n === 5) return ['Finalizada', 'ok'];
    if (n === 4) return ['Em andamento', 'pr'];
    if (n === 3) return ['Pendente', 'wn'];
    return ['Status ' + (st != null ? st : '-'), 'nt'];
  }

  function loadParcelTasks(page, silent, onDone) {
    if (page != null) S.psTaskPage = page;
    if (!silent) { S.psLd = true; S.psErr = ''; S.psView = 'tasks'; draw({ nav: true }); }
    var stId = S.stationId || 10431;
    var url = '/api/in-station/parcel/v2/task/list?station_id=' + encodeURIComponent(stId)
      + '&count=24&pageno=' + (S.psTaskPage || 1);
    api(url).then(function (d) {
      S.psTasks = (d && d.list) || [];
      S.psTaskTotal = (d && d.total != null) ? Number(d.total) : S.psTasks.length;
      S.sync = nowS();
      S.psLd = false;
      S.psErr = '';
      draw({ silent: !!silent });
    }).catch(function (e) {
      S.psLd = false;
      if (!silent) { S.psErr = e && e.message ? e.message : 'Erro ao listar tasks de Parcel'; draw(); }
    }).finally(function () { if (onDone) onDone(); });
  }

  function loadParcelOrders(page, silent, onDone) {
    if (!S.psTask) { if (onDone) onDone(); return; }
    if (page != null) S.psOrdPage = page;
    var stId = S.stationId || 10431;
    var url = '/api/in-station/parcel/task/order/search?station_id=' + encodeURIComponent(stId)
      + '&pageno=' + (S.psOrdPage || 1) + '&count=24&task_id=' + encodeURIComponent(S.psTask.task_id) + '&fetch_method=3';
    api(url).then(function (d) {
      S.psOrders = (d && d.list) || [];
      S.psOrdTotal = (d && d.total != null) ? Number(d.total) : S.psOrders.length;
      if (!silent && S.mod === 'parcel' && S.psView === 'detail') draw({ silent: true });
    }).catch(function () {}).finally(function () { if (onDone) onDone(); });
  }

  function loadParcelDetail(task, silent, onDone) {
    if (!task) { if (onDone) onDone(); return; }
    var isSame = S.psTask && S.psTask.task_id === task.task_id && S.psView === 'detail';
    if (!silent && !isSame) {
      S.psTask = task;
      S.psView = 'detail';
      S.psLd = true;
      S.psErr = '';
      S.psOrdPage = 1;
      S.psTab = 'feed';
      draw({ nav: true });
    }
    var stId = S.stationId || 10431;
    var detUrl = '/api/in-station/parcel/v2/task/detail?station_id=' + encodeURIComponent(stId)
      + '&task_id=' + encodeURIComponent(task.task_id);
    var ordUrl = '/api/in-station/parcel/task/order/search?station_id=' + encodeURIComponent(stId)
      + '&pageno=' + (S.psOrdPage || 1) + '&count=24&task_id=' + encodeURIComponent(task.task_id) + '&fetch_method=3';
    Promise.all([api(detUrl), api(ordUrl)]).then(function (res) {
      S.psDetail = res[0] || {};
      var ord = res[1] || {};
      S.psOrders = ord.list || [];
      S.psOrdTotal = ord.total != null ? Number(ord.total) : S.psOrders.length;
      S.sync = nowS();
      S.psLd = false;
      S.psErr = '';
      draw({ silent: !!silent });
    }).catch(function (e) {
      S.psLd = false;
      if (!silent) { S.psErr = e && e.message ? e.message : 'Erro ao carregar detalhe da task'; draw(); }
    }).finally(function () { if (onDone) onDone(); });
  }

  function isParcelTaskOpen(t) {
    if (!t) return false;
    var st = (S.psDetail && t === S.psTask && S.psDetail.status != null) ? S.psDetail.status : t.status;
    return Number(st) === 4;
  }

  function submitParcelScan(brRaw, cb) {
    var br = String(brRaw || '').trim().toUpperCase();
    if (!br || !S.psTask) { if (cb) cb(null); return; }
    if (!isParcelTaskOpen(S.psTask)) {
      toast('Esta task está encerrada e não aceita bipagem.');
      if (cb) cb(null);
      return;
    }
    unlockParcelAudio();
    var stId = S.stationId || 10431;
    S.psBusy = true;
    var body = {
      station_id: Number(stId),
      task_id: S.psTask.task_id,
      shipment_id: br,
      operator: S.userEmail || S.userName || '',
      operation_device: 1
    };
    api('/api/in-station/parcel/scan', {
      method: 'POST',
      body: body
    }).then(function (data) {
      var catKey = classifyParcelScan(data);
      var cat = PARCEL_CATS[catKey] || PARCEL_CATS.delivery;
      var msg = (data && data.scan_msg) || cat.label;
      var entry = {
        br: br,
        cat: catKey,
        label: cat.label,
        short: cat.short,
        msg: msg,
        hv: !!(data && data.prompt_hv_order),
        ts: nowS(),
        ok: true
      };
      S.psLast = entry;
      S.psFeed.unshift(entry);
      if (S.psFeed.length > 200) S.psFeed.pop();
      S.psIn = '';
      S.psBusy = false;
      playParcelTone(catKey);
      if (S.mod === 'parcel' && S.psView === 'detail') draw({ silent: true });
      if (cb) cb(entry);
      loadParcelDetail(S.psTask, true);
    }).catch(function (e) {
      var errMsg = (e && e.message) ? e.message : 'Falha ao bipar';
      var entry = {
        br: br,
        cat: 'error',
        label: 'ERRO',
        short: 'Erro',
        msg: errMsg,
        hv: false,
        ts: nowS(),
        ok: false
      };
      S.psLast = entry;
      S.psFeed.unshift(entry);
      if (S.psFeed.length > 200) S.psFeed.pop();
      S.psBusy = false;
      playParcelTone('error');
      if (S.mod === 'parcel' && S.psView === 'detail') draw({ silent: true });
      if (cb) cb(entry);
    });
  }

  function openParcelCamera() {
    unlockParcelAudio();
    var stream = null, timer = null, active = true, tickBusy = false, frameIdx = 0;
    var mode = S.psCamMode === 'multi' ? 'multi' : 'single';
    var recentMap = {};
    var inFlight = {};
    var lastCandidate = '', lastCandidateCount = 0;

    var ov = document.createElement('div');
    ov.className = 'xcam';
    ov.style.cssText = 'justify-content:flex-start;padding:max(14px,env(safe-area-inset-top)) 12px max(18px,env(safe-area-inset-bottom));overflow-y:auto;-webkit-overflow-scrolling:touch;';
    ov.innerHTML = '<div style="width:100' + P + ';max-width:400px;flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">'
      + '<strong style="font-size:14.5px;color:#fff;">Parcel Sweeper</strong>'
      + '<div style="display:flex;gap:6px;align-items:center;">'
      + '<button type="button" id="ps-cam-snd" style="background:rgba(255,255,255,.14);color:#fff;border:1px solid rgba(255,255,255,.28);border-radius:6px;padding:5px 9px;font-size:11.5px;font-weight:600;">' + (S.psSound ? 'Som ON' : 'Som OFF') + '</button>'
      + '<button type="button" id="ps-cam-cls" style="background:rgba(255,255,255,.18);color:#fff;border:1px solid rgba(255,255,255,.32);border-radius:6px;padding:5px 11px;font-size:12px;font-weight:600;">Fechar</button>'
      + '</div></div>'
      + '<div style="width:100' + P + ';max-width:400px;flex-shrink:0;display:flex;gap:6px;margin-bottom:8px;">'
      + '<button type="button" id="ps-m-single" style="flex:1;min-height:34px;border-radius:6px;font-size:12px;font-weight:600;border:1px solid rgba(255,255,255,.28);' + (mode === 'single' ? 'background:#FFFFFF;color:#111827;' : 'background:rgba(255,255,255,.1);color:#E5E7EB;') + '">Unitário (fecha)</button>'
      + '<button type="button" id="ps-m-multi" style="flex:1;min-height:34px;border-radius:6px;font-size:12px;font-weight:600;border:1px solid rgba(255,255,255,.28);' + (mode === 'multi' ? 'background:#FFFFFF;color:#111827;' : 'background:rgba(255,255,255,.1);color:#E5E7EB;') + '">Contínuo (multi)</button>'
      + '</div>'
      + '<div id="ps-cam-box" style="position:relative;width:100' + P + ';max-width:400px;height:42vh;min-height:240px;max-height:340px;flex-shrink:0;border-radius:10px;overflow:hidden;background:#000;border:1px solid rgba(255,255,255,.18);">'
      + '<video id="sx-vid" autoplay playsinline webkit-playsinline muted style="position:absolute;inset:0;width:100' + P + ';height:100' + P + ';max-width:none;border:0;border-radius:0;background:#000;object-fit:cover;display:block;"></video>'
      + '<div id="ps-cam-frame" style="position:absolute;left:7' + P + ';right:7' + P + ';top:50' + P + ';height:132px;transform:translateY(-50' + P + ');border:2.5px solid #E03E23;border-radius:8px;box-shadow:0 0 0 9999px rgba(0,0,0,.34);pointer-events:none;transition:border-color .15s;"></div>'
      + '<div id="ps-cam-tools" style="position:absolute;right:8px;bottom:8px;display:flex;gap:6px;z-index:2;"></div>'
      + '</div>'
      + '<div id="ps-cam-banner" style="width:100' + P + ';max-width:400px;flex-shrink:0;margin-top:8px;padding:10px 12px;border-radius:8px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.18);color:#E5E7EB;text-align:center;font-size:12.5px;">Aponte para o QR Code ou Código de Barras (BR / SPXBR)...</div>'
      + '<div style="width:100' + P + ';max-width:400px;flex-shrink:0;margin-top:8px;background:rgba(15,23,42,.82);border:1px solid rgba(255,255,255,.16);border-radius:8px;padding:8px 10px;">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:11.5px;color:#CBD5E1;font-weight:600;">'
      + '<span>Bipados na sessão</span><span id="ps-cam-cnt">' + S.psFeed.length + '</span>'
      + '</div>'
      + '<div id="ps-cam-list" style="max-height:175px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;"></div>'
      + '</div>';
    document.body.appendChild(ov);

    var banner = ov.querySelector('#ps-cam-banner');
    var frameEl = ov.querySelector('#ps-cam-frame');
    var toolsEl = ov.querySelector('#ps-cam-tools');
    var cntEl = ov.querySelector('#ps-cam-cnt');
    var listEl = ov.querySelector('#ps-cam-list');
    var btnSingle = ov.querySelector('#ps-m-single');
    var btnMulti = ov.querySelector('#ps-m-multi');
    var btnSnd = ov.querySelector('#ps-cam-snd');

    function paintFeed() {
      if (cntEl) cntEl.textContent = String(S.psFeed.length);
      if (!listEl) return;
      if (!S.psFeed.length) {
        listEl.innerHTML = '<div style="font-size:11.5px;color:#94A3B8;text-align:center;padding:8px 0;">Nenhum BR bipado ainda.</div>';
        return;
      }
      var html = '';
      S.psFeed.slice(0, 20).forEach(function (it) {
        var c = PARCEL_CATS[it.cat] || PARCEL_CATS.delivery;
        html += '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 8px;border-radius:6px;background:' + c.bg + ';border:1px solid ' + c.bd + ';color:' + c.fg + ';">'
          + '<span style="font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;color:#111827;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(it.br) + '</span>'
          + '<span style="display:flex;align-items:center;gap:6px;flex-shrink:0;">'
          + '<span style="font-size:10px;color:#64748B;font-variant-numeric:tabular-nums;">' + esc(it.ts || '') + '</span>'
          + '<span style="font-size:10.5px;font-weight:700;">' + esc(c.short) + '</span>'
          + '</span></div>';
      });
      listEl.innerHTML = html;
    }

    function paintBanner(entry) {
      if (!banner) return;
      var c = PARCEL_CATS[entry.cat] || PARCEL_CATS.delivery;
      banner.style.background = c.solid;
      banner.style.borderColor = c.bd;
      banner.style.color = '#FFFFFF';
      banner.innerHTML = '<div style="font-size:16px;font-weight:800;letter-spacing:.4px;">' + esc(c.label) + (entry.hv ? ' · HIGH VALUE' : '') + '</div>'
        + '<div style="font-size:12.5px;font-weight:600;margin-top:2px;font-variant-numeric:tabular-nums;">' + esc(entry.br) + '</div>'
        + (entry.msg ? '<div style="font-size:11px;opacity:.92;margin-top:1px;">' + esc(entry.msg) + '</div>' : '');
      if (frameEl) {
        frameEl.style.borderColor = c.solid;
        setTimeout(function () { if (active && frameEl) frameEl.style.borderColor = '#E03E23'; }, 900);
      }
    }

    function paintModeBtns() {
      S.psCamMode = mode;
      btnSingle.style.background = mode === 'single' ? '#FFFFFF' : 'rgba(255,255,255,.1)';
      btnSingle.style.color = mode === 'single' ? '#111827' : '#E5E7EB';
      btnMulti.style.background = mode === 'multi' ? '#FFFFFF' : 'rgba(255,255,255,.1)';
      btnMulti.style.color = mode === 'multi' ? '#111827' : '#E5E7EB';
    }

    paintFeed();
    btnSingle.onclick = function () { mode = 'single'; paintModeBtns(); };
    btnMulti.onclick = function () { mode = 'multi'; paintModeBtns(); };
    btnSnd.onclick = function () {
      S.psSound = !S.psSound;
      btnSnd.textContent = S.psSound ? 'Som ON' : 'Som OFF';
      if (S.psSound) playParcelTone('delivery');
    };

    function stop() {
      active = false;
      if (timer) { clearTimeout(timer); timer = null; }
      if (stream) { try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {} }
      ov.remove();
      window.__sxCamStop = null;
      if (S.mod === 'parcel') draw({ silent: true });
    }
    window.__sxCamStop = stop;
    ov.querySelector('#ps-cam-cls').onclick = stop;

    var cv = document.createElement('canvas');
    var ctx = cv.getContext('2d', { willReadFrequently: true });
    var qrFn = null;
    try { qrFn = getJsQR(); } catch (_) { qrFn = null; }
    var zScanner = null;
    loadZBar().then(function (sc) { zScanner = sc; });

    function extractCode(raw) {
      var val = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!val) return '';
      var exact = val.match(/((?:SPX)?BR[A-Z0-9]{13})/);
      if (exact) return exact[1];
      var m = val.match(/((?:SPX)?BR[A-Z0-9]{8,})/);
      return m ? m[1] : '';
    }
    function isPrioritySpx(code) { return /^(?:SPX)?BR[A-Z0-9]{13}$/.test(code); }

    function handleHit(raw) {
      var val = extractCode(raw);
      if (!val || !active) return false;
      if (!isPrioritySpx(val)) {
        if (val === lastCandidate) lastCandidateCount++;
        else { lastCandidate = val; lastCandidateCount = 1; }
        if (lastCandidateCount < 2) return false;
      }
      var now = Date.now();
      if (recentMap[val] && (now - recentMap[val]) < 3500) return false;
      if (inFlight[val]) return false;
      recentMap[val] = now;
      inFlight[val] = true;

      if (mode === 'single') {
        stop();
        submitParcelScan(val);
        return true;
      }

      if (banner) {
        banner.style.background = 'rgba(255,255,255,.16)';
        banner.style.color = '#FFFFFF';
        banner.textContent = 'Processando ' + val + '...';
      }
      submitParcelScan(val, function (entry) {
        delete inFlight[val];
        if (!active || !entry) return;
        paintBanner(entry);
        paintFeed();
      });
      return false;
    }

    function captureToCanvas(srcEl, sw, sh, mMode, boostContrast) {
      if (!ctx || !sw || !sh) return null;
      var sx = 0, sy = 0, cw = sw, ch = sh, maxD = 1280;
      if (mMode === 'wide') {
        cw = Math.round(sw * 0.92); ch = Math.round(sh * 0.34);
        sx = Math.round((sw - cw) / 2); sy = Math.round((sh - ch) / 2); maxD = 1400;
      } else if (mMode === 'center') {
        var side = Math.round(Math.min(sw, sh) * 0.60);
        cw = side; ch = side; sx = Math.round((sw - side) / 2); sy = Math.round((sh - side) / 2); maxD = 820;
      }
      var scale = Math.min(1, maxD / Math.max(cw, ch));
      var w = Math.max(1, Math.round(cw * scale)), h = Math.max(1, Math.round(ch * scale));
      cv.width = w; cv.height = h;
      try {
        ctx.filter = boostContrast ? 'grayscale(1) contrast(1.65) brightness(1.05)' : 'none';
      } catch (_) {}
      ctx.drawImage(srcEl, sx, sy, cw, ch, 0, 0, w, h);
      try { ctx.filter = 'none'; } catch (_) {}
      return ctx.getImageData(0, 0, w, h);
    }

    function pickBest(list) {
      var best = '';
      for (var i = 0; i < (list || []).length; i++) {
        var t = extractCode(list[i]);
        if (!t) continue;
        if (isPrioritySpx(t)) return t;
        if (!best) best = t;
      }
      return best;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      banner.textContent = 'Câmera indisponível neste navegador.';
      return;
    }

    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, advanced: [{ focusMode: 'continuous' }] },
      audio: false
    }).catch(function () {
      return navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    }).catch(function () {
      return navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    }).then(function (s) {
      if (!active) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
      stream = s;
      var v = ov.querySelector('#sx-vid');
      v.muted = true; v.playsInline = true; v.autoplay = true;
      v.setAttribute('playsinline', 'true'); v.setAttribute('webkit-playsinline', 'true'); v.setAttribute('muted', 'true');
      v.srcObject = s;
      var pr = v.play ? v.play() : null;
      if (pr && pr.catch) pr.catch(function () {});

      // Torch & Zoom controls when supported by device camera
      try {
        var track = s.getVideoTracks && s.getVideoTracks()[0];
        var caps = track && track.getCapabilities ? track.getCapabilities() : null;
        if (caps && toolsEl) {
          if (caps.torch) {
            var torchOn = false;
            var tb = document.createElement('button');
            tb.type = 'button';
            tb.textContent = 'Luz';
            tb.style.cssText = 'background:rgba(15,23,42,.72);color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:6px;padding:5px 9px;font-size:11.5px;font-weight:600;';
            tb.onclick = function () {
              torchOn = !torchOn;
              track.applyConstraints({ advanced: [{ torch: torchOn }] }).then(function () {
                tb.style.background = torchOn ? '#F59E0B' : 'rgba(15,23,42,.72)';
                tb.style.color = torchOn ? '#111827' : '#fff';
              }).catch(function () { torchOn = !torchOn; });
            };
            toolsEl.appendChild(tb);
          }
          if (caps.zoom && caps.zoom.max >= 1.5) {
            var zSteps = [1, Math.min(caps.zoom.max, 1.5), Math.min(caps.zoom.max, 2)].filter(function (z, i, a) { return a.indexOf(z) === i; });
            var zi = 0;
            var zb = document.createElement('button');
            zb.type = 'button';
            zb.textContent = '1x';
            zb.style.cssText = 'background:rgba(15,23,42,.72);color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:6px;padding:5px 9px;font-size:11.5px;font-weight:600;';
            zb.onclick = function () {
              zi = (zi + 1) % zSteps.length;
              var zVal = zSteps[zi];
              track.applyConstraints({ advanced: [{ zoom: zVal }] }).then(function () {
                zb.textContent = (Math.round(zVal * 10) / 10) + 'x';
              }).catch(function () {});
            };
            toolsEl.appendChild(zb);
          }
        }
      } catch (_) {}

      var bd = null;
      if (typeof window.BarcodeDetector !== 'undefined') {
        try { bd = new window.BarcodeDetector({ formats: ['qr_code', 'code_128', 'code_39', 'code_93', 'ean_13'] }); } catch (_) { bd = null; }
      }

      function schedule() { if (active) timer = setTimeout(tick, 50); }
      function tick() {
        if (!active) return;
        if (tickBusy || v.readyState < 2 || !v.videoWidth || !v.videoHeight) { schedule(); return; }
        tickBusy = true;
        frameIdx++;
        var mMode = (frameIdx % 3 === 0) ? 'full' : ((frameIdx % 3 === 1) ? 'wide' : 'center');
        var boost = (frameIdx % 2 === 0);
        var imgData = null;
        try { imgData = captureToCanvas(v, v.videoWidth, v.videoHeight, mMode, boost); } catch (_) {}

        var p = (zScanner && window.zbarWasm && imgData)
          ? window.zbarWasm.scanImageData(imgData, zScanner).then(function (syms) {
              var vals = [];
              for (var i = 0; i < (syms || []).length; i++) { try { vals.push(syms[i].decode()); } catch (_) {} }
              return pickBest(vals);
            }).catch(function () { return ''; })
          : Promise.resolve('');

        p.then(function (zHit) {
          if (!active) return true;
          if (zHit && handleHit(zHit)) return true;
          if (qrFn && imgData) {
            var q = qrFn(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'attemptBoth' });
            if (q && q.data && handleHit(q.data)) return true;
          }
          if (bd) {
            return bd.detect(v).then(function (cs) {
              if (!active) return true;
              var h = pickBest((cs || []).map(function (c) { return c.rawValue; }));
              return !!(h && handleHit(h));
            }).catch(function () { return false; });
          }
          return false;
        }).then(function (done) {
          tickBusy = false;
          if (!done) schedule();
        }).catch(function () {
          tickBusy = false;
          schedule();
        });
      }
      schedule();
    }).catch(function (e) {
      banner.textContent = 'Câmera bloqueada (' + (e && e.message ? e.message : 'erro') + ').';
    });
  }

  function renderParcel() {
    var h = '';
    if (S.psErr) h += '<div class="xc" style="color:#B91C1C;border-color:#FECACA;background:#FEF2F2;margin-bottom:8px;">' + esc(S.psErr) + '</div>';
    if (S.psLd) return h + '<div class="xc" style="text-align:center;color:#525866;padding:24px 12px;">Carregando Parcel Sweeper...</div>';

    if (S.psView === 'tasks') {
      if (!S.psTasks.length) {
        return h + '<div class="xc" style="text-align:center;color:#858C97;padding:22px 12px;">Nenhuma task de Parcel encontrada.</div>';
      }
      h += '<div class="xlist">';
      S.psTasks.forEach(function (t) {
        var si = parcelTaskSt(t.status);
        var rate = t.expected_scanned_rate_str || (t.expected ? (Math.round(((t.expected_scanned || 0) / t.expected) * 100) + P) : '-');
        h += '<div class="xrow tp" data-pstid="' + esc(t.task_id) + '">'
          + '<div class="xrw" style="margin-bottom:4px;">'
          + '<span style="font-size:14.5px;font-weight:700;color:#111827;font-variant-numeric:tabular-nums;">' + esc(t.date || t.task_id) + '</span>'
          + '<span class="xg g' + si[1] + '">' + esc(si[0]) + '</span></div>'
          + '<div class="xrw" style="font-size:11.5px;color:#525866;margin-bottom:6px;">'
          + '<span style="font-family:monospace;">' + esc(t.task_id) + '</span>'
          + '<span>Taxa: <strong style="color:#111827;">' + esc(rate) + '</strong></span></div>'
          + '<div class="xstat xstat4" style="margin-top:4px;padding-top:6px;">'
          + '<div class="xstat-i"><div class="xkl">Expected</div><div class="xkv">' + (t.expected || 0) + '</div></div>'
          + '<div class="xstat-i"><div class="xkl">Scanned</div><div class="xkv cok">' + (t.scanned || 0) + '</div></div>'
          + '<div class="xstat-i"><div class="xkl">Unscanned</div><div class="xkv ' + ((t.unscanned || 0) > 0 ? 'cer' : 'cmut') + '">' + (t.unscanned || 0) + '</div></div>'
          + '<div class="xstat-i"><div class="xkl">Exception</div><div class="xkv ' + ((t.exception || 0) > 0 ? 'cwn' : 'cmut') + '">' + (t.exception || 0) + '</div></div>'
          + '</div></div>';
      });
      h += '</div>';
      return h;
    }

    // Detail + Scanner View
    var tk = S.psTask || {};
    var dt = S.psDetail || tk;
    var si = parcelTaskSt(dt.status != null ? dt.status : tk.status);
    h += '<div class="xc">'
      + '<div class="xrw" style="margin-bottom:6px;">'
      + '<span style="font-size:14px;font-weight:700;color:#111827;font-family:monospace;">' + esc(tk.task_id || '-') + '</span>'
      + '<span class="xg g' + si[1] + '">' + esc(si[0]) + '</span></div>'
      + '<div class="xstat xstat4">'
      + '<div class="xstat-i"><div class="xkl">Expected</div><div class="xkv">' + (dt.expected || 0) + '</div></div>'
      + '<div class="xstat-i"><div class="xkl">Scanned</div><div class="xkv cok">' + (dt.scanned || 0) + '</div></div>'
      + '<div class="xstat-i"><div class="xkl">Unscanned</div><div class="xkv ' + ((dt.unscanned || 0) > 0 ? 'cer' : 'cmut') + '">' + (dt.unscanned || 0) + '</div></div>'
      + '<div class="xstat-i"><div class="xkl">Backlog</div><div class="xkv">' + (dt.backlog || 0) + '</div></div>'
      + '</div>'
      + '<div class="xstat xstat4">'
      + '<div class="xstat-i"><div class="xkl">Exception</div><div class="xkv ' + ((dt.exception || 0) > 0 ? 'cer' : 'cmut') + '">' + (dt.exception || 0) + '</div></div>'
      + '<div class="xstat-i"><div class="xkl">Liquidate</div><div class="xkv ' + ((dt.liquidate || 0) > 0 ? 'cwn' : 'cmut') + '">' + (dt.liquidate || 0) + '</div></div>'
      + '<div class="xstat-i"><div class="xkl">Misplaced</div><div class="xkv ' + ((dt.misplaced || 0) > 0 ? 'cvt' : 'cmut') + '">' + (dt.misplaced || 0) + '</div></div>'
      + '<div class="xstat-i"><div class="xkl">Missing</div><div class="xkv ' + ((dt.missing || 0) > 0 ? 'cer' : 'cmut') + '">' + (dt.missing || 0) + '</div></div>'
      + '</div></div>';

    // Mode + Scan Controls (only when task is open)
    var isTaskOpen = Number(dt.status != null ? dt.status : tk.status) === 4;
    if (isTaskOpen) {
      h += '<div class="xc" style="padding:10px 12px;">'
        + '<div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;">'
        + '<div class="xsg" style="flex:1;margin:0;">'
        + '<div class="xsgb ' + (S.psCamMode === 'single' ? 'on' : '') + '" data-psmode="single">Unitário</div>'
        + '<div class="xsgb ' + (S.psCamMode === 'multi' ? 'on' : '') + '" data-psmode="multi">Contínuo</div>'
        + '</div>'
        + '<button type="button" class="xb" id="sxps-snd" style="min-height:36px;padding:0 10px;font-size:12px;">' + (S.psSound ? 'Som ON' : 'Som OFF') + '</button>'
        + '</div>'
        + '<div class="xin-row" style="margin-bottom:0;">'
        + '<input class="xin" id="sxpsin" placeholder="Bipar ou digitar BR..." value="' + esc(S.psIn) + '" style="margin:0;flex:1;">'
        + '<button type="button" class="xb" id="sxpscam" aria-label="Câmera">' + svgCam + '</button>'
        + '<button type="button" class="xb xbo" id="sxpsgo"' + (S.psBusy ? ' disabled' : '') + '>Bipar</button>'
        + '</div></div>';
    } else {
      h += '<div class="xc" style="padding:10px 12px;text-align:center;color:#6B7280;font-size:12.5px;background:#F9FAFB;">'
        + 'Tarefa não está aberta (' + esc(si[0]) + '). Bipagem desabilitada.'
        + '</div>';
    }

    // Last scan big destination banner
    if (S.psLast) {
      var lc = PARCEL_CATS[S.psLast.cat] || PARCEL_CATS.delivery;
      h += '<div class="xc" style="background:' + lc.bg + ';border:1.5px solid ' + lc.bd + ';padding:12px 14px;">'
        + '<div class="xrw" style="margin-bottom:3px;">'
        + '<span style="font-size:15px;font-weight:800;color:' + lc.fg + ';letter-spacing:.3px;">' + esc(lc.label) + (S.psLast.hv ? ' · HV' : '') + '</span>'
        + '<span style="font-size:11px;color:' + lc.fg + ';font-variant-numeric:tabular-nums;">' + esc(S.psLast.ts) + '</span>'
        + '</div>'
        + '<div style="font-size:14px;font-weight:700;color:#111827;font-variant-numeric:tabular-nums;">' + esc(S.psLast.br) + '</div>'
        + (S.psLast.msg ? '<div style="font-size:12px;color:#374151;margin-top:2px;">' + esc(S.psLast.msg) + '</div>' : '')
        + '</div>';
    }

    // Tabs: Feed / Orders
    h += '<div class="xsg">'
      + '<div class="xsgb ' + (S.psTab === 'feed' ? 'on' : '') + '" data-pstab="feed">Bipados (' + S.psFeed.length + ')</div>'
      + '<div class="xsgb ' + (S.psTab === 'orders' ? 'on' : '') + '" data-pstab="orders">Pacotes (' + S.psOrdTotal + ')</div>'
      + '</div>';

    if (S.psTab === 'feed') {
      if (!S.psFeed.length) {
        h += '<div class="xc" style="text-align:center;color:#858C97;padding:18px 12px;">Nenhum BR bipado nesta sessão.</div>';
      } else {
        h += '<button type="button" class="xb" id="sxps-clr" style="width:100' + P + ';margin-bottom:8px;min-height:36px;font-size:12.5px;">Limpar lista da sessão</button>';
        h += '<div class="xlist">';
        S.psFeed.forEach(function (it) {
          var c = PARCEL_CATS[it.cat] || PARCEL_CATS.delivery;
          h += '<div class="xrow tp" data-br="' + esc(it.br) + '" style="border-left:4px solid ' + c.solid + ';">'
            + '<div class="xrw">'
            + '<span class="xbr-id" data-cp="' + esc(it.br) + '">' + esc(it.br) + ' <span style="color:#858C97;">' + svgCopy + '</span></span>'
            + '<span class="xg" style="background:' + c.bg + ';color:' + c.fg + ';border:1px solid ' + c.bd + ';">' + esc(c.short) + '</span>'
            + '</div>'
            + '<div class="xmt">' + esc(it.msg) + ' &bull; ' + esc(it.ts) + '</div>'
            + '</div>';
        });
        h += '</div>';
      }
    } else {
      if (!S.psOrders.length) {
        h += '<div class="xc" style="text-align:center;color:#858C97;padding:18px 12px;">Nenhum pacote retornado nesta task.</div>';
      } else {
        h += '<div class="xlist">';
        S.psOrders.forEach(function (o) {
          var ck = classifyParcelScan(o);
          var c = PARCEL_CATS[ck] || PARCEL_CATS.delivery;
          h += '<div class="xrow tp" data-br="' + esc(o.shipment_id) + '">'
            + '<div class="xrw">'
            + '<span class="xbr-id" data-cp="' + esc(o.shipment_id) + '">' + esc(o.shipment_id) + ' <span style="color:#858C97;">' + svgCopy + '</span></span>'
            + '<span class="xg" style="background:' + c.bg + ';color:' + c.fg + ';border:1px solid ' + c.bd + ';">' + esc(c.short) + '</span>'
            + '</div>'
            + '<div class="xmt">' + esc(o.next_step_action || '-') + (o.holding_time_str ? (' &bull; ' + esc(o.holding_time_str)) : '') + '</div>'
            + '</div>';
        });
        h += '</div>';
      }
    }
    return h;
  }

  function renderHome() {
    var stLabel = (S.stationCode ? '[' + S.stationCode + '] ' : '') + (S.stationName || 'LM Hub');
    var auditSub = (S.av === 'd' && S.r) ? ('Aberto: ' + S.r.target_id) : ((S.av === 'r' && S.t) ? ('Aberto: ' + S.t.validation_task_id) : '');
    var orderSub = S.brId ? ('Aberto: ' + S.brId) : '';
    var eahSub = S.eahBr ? ('Em tratativa: ' + S.eahBr) : '';

    var h = '<div class="xhome-hero">'
      + '<div class="xhome-top">'
      + '<div class="xhome-av">' + svgUser + '</div>'
      + '<div style="flex:1;min-width:0;">'
      + '<div class="xhome-hi">' + esc(S.userName || 'Operador SPX') + '</div>'
      + '<div class="xhome-sub">SPX Mobile &bull; v6.24</div>'
      + '</div>'
      + (isNativeIosApp() ? '' : '<button class="xb" id="sxcl" aria-label="Fechar" style="background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.28);color:#FFFFFF;border-radius:6px;min-height:34px;padding:6px 9px;">' + svgCls + '</button>')
      + '</div>'
      + '<div class="xhome-st">' + esc(stLabel) + '</div>'
      + '</div>';

    h += '<div class="xhome-sheet">'
      + '<div class="xhome-qbox">'
      + '<div class="xin-row" style="margin-bottom:0;">'
      + '<input class="xin" id="sxhomebr" placeholder="Pesquisar SPX TN (BR)..." value="' + esc(S.homeBr) + '" style="margin:0;flex:1;">'
      + '<button class="xb" id="sxhomecam" aria-label="Câmera">' + svgCam + '</button>'
      + '<button class="xb xbo" id="sxhomego">Buscar</button>'
      + '</div>';

    if (S.brRecent.length) {
      h += '<div class="xps" style="margin-top:10px;margin-bottom:0;">';
      S.brRecent.forEach(function (b) { h += '<div class="xp" data-brr="' + esc(b) + '">' + esc(b) + '</div>'; });
      h += '</div>';
    }
    h += '</div>';

    h += '<div class="xhome-grid">'
      + '<div class="xhome-tile" data-mod="audit">' + svgTileAudit
      + '<div><div class="xhome-tlbl">Audit Management</div>' + (auditSub ? '<div class="xhome-tsub">' + esc(auditSub) + '</div>' : '') + '</div></div>'
      + '<div class="xhome-tile" data-mod="order">' + svgTileOrder
      + '<div><div class="xhome-tlbl">Pesquisa BR</div>' + (orderSub ? '<div class="xhome-tsub">' + esc(orderSub) + '</div>' : '') + '</div></div>'
      + '<div class="xhome-tile" data-mod="eah">' + svgTileEah
      + '<div><div class="xhome-tlbl">Tratativa EHA</div>' + (eahSub ? '<div class="xhome-tsub">' + esc(eahSub) + '</div>' : '') + '</div></div>'
      + '<div class="xhome-tile" data-mod="parcel">' + svgTileParcel
      + '<div><div class="xhome-tlbl">Parcel Sweeper</div>' + (S.psTask ? '<div class="xhome-tsub">Aberto: ' + esc(S.psTask.task_id) + '</div>' : '') + '</div></div>'
      + '</div></div>';
    return h;
  }

  function renderPager(kind, page, count, total, goVal) {
    var totPages = Math.max(1, Math.ceil((total || 0) / (count || 24)));
    var p = Math.min(Math.max(1, page || 1), totPages);
    var pages = [];
    var s = Math.max(1, p - 1), e = Math.min(totPages, p + 1);
    if (s > 1) pages.push(1);
    if (s > 2) pages.push('...');
    for (var i = s; i <= e; i++) pages.push(i);
    if (e < totPages - 1) pages.push('...');
    if (e < totPages) pages.push(totPages);

    var h = '<div class="xc" style="padding:10px 12px;margin-top:4px;">'
      + '<div class="xrw" style="margin-bottom:8px;flex-wrap:wrap;gap:6px;">'
      + '<span class="xmt" style="margin:0;">Total: <b>' + (total || 0) + '</b> &bull; Pág <b>' + p + '/' + totPages + '</b></span>'
      + '<select class="xsel" data-pgsz="' + kind + '" style="width:auto;min-height:34px;padding:4px 8px;">'
      + [24, 40, 50].map(function (n) { return '<option value="' + n + '" ' + (Number(count) === n ? 'selected' : '') + '>' + n + ' / Página</option>'; }).join('')
      + '</select></div>'
      + '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">'
      + '<div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">'
      + '<button class="xb" data-pg="' + kind + ':' + Math.max(1, p - 1) + '" ' + (p <= 1 ? 'disabled style="opacity:.45;min-height:32px;padding:4px 9px;"' : 'style="min-height:32px;padding:4px 9px;"') + '>&lsaquo;</button>';
    pages.forEach(function (it) {
      if (it === '...') h += '<span style="font-size:12px;color:#8C8C8C;padding:0 2px;">&hellip;</span>';
      else h += '<button class="xb ' + (it === p ? 'xbo' : '') + '" data-pg="' + kind + ':' + it + '" style="min-height:32px;padding:4px 9px;min-width:30px;">' + it + '</button>';
    });
    h += '<button class="xb" data-pg="' + kind + ':' + Math.min(totPages, p + 1) + '" ' + (p >= totPages ? 'disabled style="opacity:.45;min-height:32px;padding:4px 9px;"' : 'style="min-height:32px;padding:4px 9px;"') + '>&rsaquo;</button></div>'
      + '<div style="display:flex;gap:4px;align-items:center;">'
      + '<input class="xin" id="sxpg-' + kind + '" type="number" min="1" max="' + totPages + '" placeholder="Pág" value="' + esc(goVal || '') + '" style="width:62px;min-height:32px;padding:4px 6px;margin:0;text-align:center;">'
      + '<button class="xb xbo" data-pggo="' + kind + '" style="min-height:32px;padding:4px 10px;">Ir</button>'
      + '</div></div></div>';
    return h;
  }

  function renderAudit() {
    var h = '';
    if (S.av === 't') {
      var cAll = S.ts.length;
      var cAm = S.ts.filter(function (t) { return t._p === 'AM'; }).length;
      var cPm = S.ts.filter(function (t) { return t._p === 'PM'; }).length;
      var vtActFlt = (S.vtStatus ? 1 : 0) + (S.vtStart || S.vtEnd ? 1 : 0) + (S.vtAt ? 1 : 0) + (S.vtBr ? 1 : 0);

      h += '<div class="xsg">'
        + '<div class="xsgb ' + (S.per === 'ALL' ? 'on' : '') + '" data-per="ALL">Todas (' + cAll + ')</div>'
        + '<div class="xsgb ' + (S.per === 'AM' ? 'on' : '') + '" data-per="AM">AM (' + cAm + ')</div>'
        + '<div class="xsgb ' + (S.per === 'PM' ? 'on' : '') + '" data-per="PM">PM (' + cPm + ')</div></div>';

      h += '<div class="xin-row">'
        + '<input class="xin" id="sxvq" placeholder="Buscar VT, AT/TO, BR ou operador..." value="' + esc(S.vq) + '" style="margin:0;flex:1;">'
        + '<button class="xb" id="sxvtcam" aria-label="Câmera">' + svgCam + '</button>'
        + '<button class="xb xbo" id="sxvtgo">Buscar</button>'
        + '<button class="xb ' + (S.vtFltOpen || vtActFlt ? 'xbl' : '') + '" id="sxvtfltb">Filtros' + (vtActFlt ? ' (' + vtActFlt + ')' : '') + '</button>'
        + '</div>';

      if (S.vtFltOpen) {
        h += '<div class="xflt">'
          + '<span class="xfl-lbl">Status da VT</span>'
          + '<div class="xps">'
          + '<div class="xp ' + (S.vtStatus === '' ? 'on' : '') + '" data-vts="">Todos</div>'
          + '<div class="xp ' + (S.vtStatus === '1' ? 'on' : '') + '" data-vts="1">Not Started</div>'
          + '<div class="xp ' + (S.vtStatus === '2' ? 'on' : '') + '" data-vts="2">In Progress</div>'
          + '<div class="xp ' + (S.vtStatus === '3' ? 'on' : '') + '" data-vts="3">Completed</div>'
          + '</div>'
          + '<div class="xflt-g">'
          + '<div><span class="xfl-lbl">AT/TO ID</span><input class="xin" id="sxvtat" placeholder="Ex: AT2026..." value="' + esc(S.vtAt) + '" style="padding:7px 9px;"></div>'
          + '<div><span class="xfl-lbl">SPX Tracking (BR)</span><input class="xin" id="sxvtbr" placeholder="Ex: BR266..." value="' + esc(S.vtBr) + '" style="padding:7px 9px;"></div>'
          + '</div>'
          + '<div class="xflt-g">'
          + '<div><span class="xfl-lbl">Data Início</span><input type="date" class="xin" id="sxvtst" value="' + esc(S.vtStart) + '" style="padding:7px 9px;"></div>'
          + '<div><span class="xfl-lbl">Data Fim</span><input type="date" class="xin" id="sxvten" value="' + esc(S.vtEnd) + '" style="padding:7px 9px;"></div>'
          + '</div>'
          + '<div style="display:flex;gap:8px;">'
          + '<button class="xb xbo" id="sxvtapply" style="flex:1;">Aplicar Filtros</button>'
          + '<button class="xb" id="sxvtreset">Reset</button>'
          + '</div></div>';
      }

      var q = S.vq.trim().toLowerCase();
      var ls = S.ts.filter(function (t) {
        if (S.per !== 'ALL' && t._p !== S.per) return false;
        if (q && t.validation_task_id.toLowerCase().indexOf(q) < 0 && (t.validation_task_operator || '').toLowerCase().indexOf(q) < 0 && q.indexOf('br') !== 0 && q.indexOf('at') !== 0 && q.indexOf('to') !== 0) return false;
        return true;
      });
      if (!ls.length) {
        h += '<div class="xc" style="text-align:center;color:#8C8C8C;">Nenhuma Validation Task encontrada.</div>';
      } else {
        h += '<div class="xlist">';
        ls.forEach(function (t) {
          var tot = t.total_target_qty || 0, val = t.validated_target_qty || 0, fl = Math.max(0, tot - val);
          var pc = tot ? Math.min(100, Math.round(val / tot * 100)) : 0;
          var isDone = t.validation_task_status === 3 || (tot > 0 && fl === 0);
          var isProg = !isDone && t.validation_task_status === 2;
          var stLbl = isDone ? 'Concluído' : (isProg ? 'Em andamento' : 'Pendente');
          var stColor = isDone ? '#0F7B45' : (isProg ? '#111827' : '#B45309');
          var winLbl = t._p === 'AM' ? 'AM' : (t._p === 'PM' ? 'PM' : '');
          var scVal = t.scanned_parcel_qty || 0;
          var inVal = t.total_initial_parcel_qty || t.initial_qty || 0;
          var fiVal = t.total_final_parcel_qty || t.final_qty || 0;
          var fmtN = function (n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
          var dtStr = t.create_time ? fdt(t.create_time) : '-';
          var dtParts = dtStr.split(' ');
          var dateMain = dtParts[0] || dtStr;
          var timeMain = dtParts[1] || '';
          h += '<div class="xrow tp" data-tid="' + esc(t.validation_task_id) + '" style="padding:12px 13px;border-color:#E5E7EB;">'
            + '<div class="xrw" style="align-items:flex-start;gap:8px;">'
            + '<div style="min-width:0;">'
            + '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">'
            + '<span style="font-size:15px;font-weight:600;color:#111827;letter-spacing:-0.015em;font-variant-numeric:tabular-nums;">' + esc(dateMain) + '</span>'
            + (timeMain ? '<span style="font-size:12.5px;font-weight:400;color:#6B7280;font-variant-numeric:tabular-nums;">' + esc(timeMain) + '</span>' : '')
            + (winLbl ? '<span style="font-size:10.5px;font-weight:600;color:#111827;background:#F3F4F6;border:1px solid #E5E7EB;padding:1px 6px;border-radius:4px;letter-spacing:0.03em;">' + winLbl + '</span>' : '')
            + '</div>'
            + '<div style="font-size:11.5px;color:#6B7280;margin-top:2px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:0.01em;">' + esc(t.validation_task_id) + '</div>'
            + '</div>'
            + '<div style="text-align:right;flex-shrink:0;">'
            + '<div style="font-size:11.5px;font-weight:600;color:' + stColor + ';white-space:nowrap;">' + stLbl + (fl > 0 ? ' (' + fl + ')' : '') + '</div>'
            + (tot > 0 ? '<div style="font-size:11px;color:#6B7280;margin-top:2px;font-variant-numeric:tabular-nums;">' + val + '/' + tot + ' ATs &middot; ' + pc + P + '</div>' : '')
            + '</div>'
            + '</div>'
            + (tot > 0 ? '<div style="height:3px;background:#F1F3F5;border-radius:99px;margin-top:10px;overflow:hidden;"><div style="height:100' + P + ';width:' + pc + P + ';background:' + (pc === 100 ? '#0F7B45' : '#374151') + ';border-radius:99px;"></div></div>' : '')
            + '<div class="xstat xstat3" style="margin-top:10px;padding-top:9px;border-top:1px solid #F1F3F5;">'
            + '<div class="xstat-i"><div class="xkl">Bipados</div><div class="xkv" style="font-size:13.5px;font-weight:600;color:#111827;">' + fmtN(scVal) + '</div></div>'
            + '<div class="xstat-i"><div class="xkl">Inicial</div><div class="xkv" style="font-size:13.5px;font-weight:500;color:' + (inVal > 0 ? '#374151' : '#9CA3AF') + ';">' + fmtN(inVal) + '</div></div>'
            + '<div class="xstat-i"><div class="xkl">Final</div><div class="xkv" style="font-size:13.5px;font-weight:500;color:' + (fiVal > 0 ? '#374151' : '#9CA3AF') + ';">' + fmtN(fiVal) + '</div></div>'
            + '</div>'
            + '<div style="margin-top:7px;font-size:11px;color:#9CA3AF;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(t.validation_task_operator || '-') + '</div>'
            + '</div>';
        });
        h += '</div>';
      }
      h += renderPager('vt', S.vtPage, S.vtCount, S.vtTotal, S.vtGo);
    } else if (S.av === 'r') {
      var m = S.meta;
      var qV = m.validated_qty != null ? m.validated_qty : S.rs.filter(function (r) { return rSt(r) === 'VAL'; }).length;
      var qN = m.not_validate_qty != null ? m.not_validate_qty : S.rs.filter(function (r) { return rSt(r) === 'NOT'; }).length;
      var qP = m.in_progress_qty != null ? m.in_progress_qty : S.rs.filter(function (r) { return rSt(r) === 'PROG'; }).length;
      var qD = m.deviated_qty != null ? m.deviated_qty : S.rs.filter(function (r) { return rSt(r) === 'DEV'; }).length;
      var totR = m.all_qty != null ? m.all_qty : S.rs.length;
      var pcR = totR ? Math.round((qV / totR) * 100) : 0;


      var sInit = 0, sScan = 0, sFin = 0, sMiss = 0, sMsrt = 0, sDup = 0;
      var opsMap = {}, revalOpsMap = {};
      var curTid = S.t && S.t.validation_task_id;
      if (curTid && S._vtOpsMap && S._vtOpsMap[curTid]) {
        S._vtOpsMap[curTid].forEach(function (op) { opsMap[op] = true; });
      }
      if (curTid && S._vtRevalOpsMap && S._vtRevalOpsMap[curTid]) {
        S._vtRevalOpsMap[curTid].forEach(function (op) { revalOpsMap[op] = true; });
      }
      var sumSrc = (curTid && S._vtAllRs && S._vtAllRs[curTid] && S._vtAllRs[curTid].length) ? S._vtAllRs[curTid] : S.rs;
      sumSrc.forEach(function (r) {
        sInit += r.initial_qty || 0;
        sScan += r.scanned_parcel_qty || 0;
        sFin += r.final_qty || 0;
        sMiss += r.missing_qty || 0;
        sMsrt += r.missort_qty || 0;
        sDup += r.duplicate_qty || 0;
        if (r.validation_operator) opsMap[r.validation_operator] = true;
        if (r.revalidation_operator) revalOpsMap[r.revalidation_operator] = true;
      });
      var opsList = Object.keys(opsMap).sort();
      var revalOpsList = Object.keys(revalOpsMap).sort();

      var fmtRn = function (n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
      h += '<div class="xc" style="padding:12px 13px;border-color:#E5E7EB;">'
        + '<div class="xrw"><div class="xsec">Resumo da VT</div>'
        + '<span style="font-size:11.5px;font-weight:600;color:' + (pcR === 100 ? '#0F7B45' : '#374151') + ';font-variant-numeric:tabular-nums;">' + (pcR === 100 ? 'Concluído · 100' + P : 'Em andamento · ' + pcR + P) + '</span></div>'
        + '<div class="xstat xstat4" style="margin-top:10px;padding-top:9px;border-top:1px solid #F1F3F5;">'
        + '<div class="xstat-i"><div class="xkl">Validadas</div><div class="xkv" style="font-size:13.5px;font-weight:600;color:#111827;">' + qV + '/' + totR + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Em prog.</div><div class="xkv" style="font-size:13.5px;font-weight:500;color:' + (qP > 0 ? '#111827' : '#9CA3AF') + ';">' + qP + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Não valid.</div><div class="xkv" style="font-size:13.5px;font-weight:500;color:' + (qN > 0 ? '#B45309' : '#9CA3AF') + ';">' + qN + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Desviadas</div><div class="xkv" style="font-size:13.5px;font-weight:500;color:' + (qD > 0 ? '#D92D20' : '#9CA3AF') + ';">' + qD + '</div></div>'
        + '</div>'
        + '<div class="xstat xstat4" style="margin-top:8px;padding-top:8px;border-top:1px solid #F1F3F5;">'
        + '<div class="xstat-i"><div class="xkl">Inicial</div><div class="xkv" style="font-size:13.5px;font-weight:500;color:' + (sInit > 0 ? '#374151' : '#9CA3AF') + ';">' + fmtRn(sInit) + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Bipados</div><div class="xkv" style="font-size:13.5px;font-weight:600;color:#111827;">' + fmtRn(sScan) + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Faltantes</div><div class="xkv" style="font-size:13.5px;font-weight:600;color:' + (sMiss > 0 ? '#D92D20' : '#9CA3AF') + ';">' + fmtRn(sMiss) + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Missort / Dup</div><div class="xkv" style="font-size:13.5px;font-weight:500;color:' + (sMsrt + sDup > 0 ? '#D92D20' : '#9CA3AF') + ';">' + sMsrt + ' / ' + sDup + '</div></div>'
        + '</div>'
        + '<div style="margin-top:10px;"><div style="display:flex;justify-content:space-between;font-size:11px;color:#6B7280;margin-bottom:5px;font-variant-numeric:tabular-nums;"><span>' + qV + ' de ' + totR + ' ATs validadas</span><span style="font-weight:600;color:#111827;">' + pcR + P + '</span></div>'
        + '<div style="height:3px;background:#F1F3F5;border-radius:99px;overflow:hidden;"><div style="height:100' + P + ';width:' + pcR + P + ';background:' + (pcR === 100 ? '#0F7B45' : '#374151') + ';border-radius:99px;"></div></div></div>'
        + '</div>';

      var rActFlt = (S.rBr ? 1 : 0) + (S.rCage ? 1 : 0) + (S.rOp ? 1 : 0) + (S.rRevalOp ? 1 : 0) + (S.rRevalCnt ? 1 : 0) + (S.rStart || S.rEnd ? 1 : 0);
      h += '<div class="xin-row">'
        + '<input class="xin" id="sxrq" placeholder="AT/TO, Gaiola (D-26) ou BR..." value="' + esc(S.rq) + '" style="margin:0;flex:1;">'
        + '<button class="xb" id="sxrcam" aria-label="Câmera">' + svgCam + '</button>'
        + '<button class="xb xbo" id="sxrgo">Buscar</button>'
        + '<button class="xb ' + (S.rFltOpen || rActFlt ? 'xbl' : '') + '" id="sxrfltb">Filtros' + (rActFlt ? ' (' + rActFlt + ')' : '') + '</button>'
        + '</div>';

      if (S.rFltOpen) {
        h += '<div class="xflt">'
          + '<div class="xflt-g">'
          + '<div><span class="xfl-lbl">SPX TN (BR)</span><input class="xin" id="sxrbr" placeholder="Ex: BR266..." value="' + esc(S.rBr) + '" style="padding:7px 9px;"></div>'
          + '<div><span class="xfl-lbl">Corridor / Cage</span><input class="xin" id="sxrcage" placeholder="Ex: D-26" value="' + esc(S.rCage) + '" style="padding:7px 9px;"></div>'
          + '</div>'
          + '<div class="xflt-g">'
          + '<div><span class="xfl-lbl">Validation Operator</span><select class="xsel" id="sxrop"><option value="">Todos</option>'
          + opsList.map(function (op) { return '<option value="' + esc(op) + '" ' + (S.rOp === op ? 'selected' : '') + '>' + esc(op) + '</option>'; }).join('')
          + '</select></div>'
          + '<div><span class="xfl-lbl">Revalidation Operator</span><select class="xsel" id="sxrrevop"><option value="">Todos</option>'
          + revalOpsList.map(function (op) { return '<option value="' + esc(op) + '" ' + (S.rRevalOp === op ? 'selected' : '') + '>' + esc(op) + '</option>'; }).join('')
          + '</select></div>'
          + '</div>'
          + '<div class="xflt-g">'
          + '<div><span class="xfl-lbl">Revalidated Count</span><select class="xsel" id="sxrrevcnt"><option value="">Todos</option><option value="0" ' + (S.rRevalCnt === '0' ? 'selected' : '') + '>0</option><option value="1+" ' + (S.rRevalCnt === '1+' ? 'selected' : '') + '>1+</option></select></div>'
          + '<div><span class="xfl-lbl">Data Validação (Início)</span><input type="date" class="xin" id="sxrst" value="' + esc(S.rStart) + '" style="padding:7px 9px;"></div>'
          + '</div>'
          + '<div style="display:flex;gap:8px;margin-top:4px;">'
          + '<button class="xb xbo" id="sxrapply" style="flex:1;">Aplicar Filtros</button>'
          + '<button class="xb" id="sxrreset">Reset</button>'
          + '</div></div>';
      }

      h += '<div class="xps">'
        + '<div class="xp ' + (S.rf === 'ALL' ? 'on' : '') + '" data-rf="ALL">Todas (' + totR + ')</div>'
        + '<div class="xp ' + (S.rf === 'ERR' ? 'on' : '') + '" data-rf="ERR">Com Falta / Erro</div>'
        + '<div class="xp ' + (S.rf === 'NOT' ? 'on' : '') + '" data-rf="NOT">Not Validated (' + qN + ')</div>'
        + '<div class="xp ' + (S.rf === 'PROG' ? 'on' : '') + '" data-rf="PROG">In Progress (' + qP + ')</div>'
        + '<div class="xp ' + (S.rf === 'DEV' ? 'on' : '') + '" data-rf="DEV">Deviated (' + qD + ')</div>'
        + '<div class="xp ' + (S.rf === 'VAL' ? 'on' : '') + '" data-rf="VAL">Validated (' + qV + ')</div>'
        + '</div>';

      var rq = S.rq.trim().toLowerCase();
      var cageQ = S.rCage.trim().toLowerCase();
      var hasActiveFlt = S.rf !== 'ALL' || (rq && rq.indexOf('br') !== 0) || cageQ || S.rOp || S.rRevalOp || S.rRevalCnt || S.rStart;
      var srcRs = (hasActiveFlt && curTid && S._vtAllRs && S._vtAllRs[curTid] && S._vtAllRs[curTid].length) ? S._vtAllRs[curTid] : S.rs;
      var rs = srcRs.filter(function (r) {
        if (rq && rq.indexOf('br') !== 0 && (r.target_id + ' ' + (r.binding_entity || '') + ' ' + (r.validation_operator || '')).toLowerCase().indexOf(rq) < 0) return false;
        if (cageQ && (r.binding_entity || '').toLowerCase().indexOf(cageQ) < 0) return false;
        if (S.rOp && (r.validation_operator || '') !== S.rOp) return false;
        if (S.rRevalOp && (r.revalidation_operator || '') !== S.rRevalOp) return false;
        if (S.rRevalCnt === '0' && (r.revalidation_count || r.revalidated_count || 0) !== 0) return false;
        if (S.rRevalCnt === '1+' && (r.revalidation_count || r.revalidated_count || 0) < 1) return false;
        if (S.rStart) {
          var ds = Math.floor(new Date(S.rStart + 'T00:00:00').getTime() / 1000);
          if ((r.validation_start_time || 0) < ds) return false;
        }
        if (S.rf === 'ERR') return (r.missing_qty || 0) + (r.missort_qty || 0) + (r.duplicate_qty || 0) > 0;
        if (S.rf !== 'ALL') return rSt(r) === S.rf;
        return true;
      });
      var pagerTotal = hasActiveFlt ? rs.length : S.rTotal;
      var pageCount = S.rCount || 24;
      var maxP = Math.max(1, Math.ceil(pagerTotal / pageCount));
      var curP = Math.min(Math.max(1, S.rPage || 1), maxP);
      var pageRs = hasActiveFlt ? rs.slice((curP - 1) * pageCount, curP * pageCount) : rs;
      if (!pageRs.length) {
        h += '<div class="xc" style="text-align:center;color:#858C97;">Nenhuma rota neste filtro.</div>';
      } else {
        h += '<div class="xlist">';
        pageRs.forEach(function (r) {
          var rCode = rSt(r);
          var stTxt = rCode === 'VAL' ? 'Validada' : (rCode === 'PROG' ? 'Em prog.' : (rCode === 'DEV' ? 'Desviada' : 'Pendente'));
          var stCol = rCode === 'VAL' ? '#0F7B45' : (rCode === 'PROG' ? '#111827' : (rCode === 'DEV' ? '#D92D20' : '#B45309'));
          var scQty = r.scanned_parcel_qty || 0, inQty = r.initial_qty || 0;
          var msrtQ = r.missort_qty || 0, missQ = r.missing_qty || 0, finQ = r.final_qty || 0;
          h += '<div class="xrow tp" data-rid="' + esc(r.target_id) + '" style="padding:11px 13px;border-color:#E5E7EB;">'
            + '<div class="xrw" style="gap:8px;">'
            + '<div style="display:flex;align-items:center;gap:6px;min-width:0;">'
            + '<span style="font-size:13.5px;font-weight:600;color:#111827;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">' + esc(r.target_id) + '</span>'
            + '<span style="font-size:10.5px;font-weight:600;color:#374151;background:#F3F4F6;border:1px solid #E5E7EB;padding:1px 6px;border-radius:4px;white-space:nowrap;">' + esc(r.binding_entity || '-') + '</span>'
            + '</div>'
            + '<div style="display:flex;gap:8px;align-items:center;flex-shrink:0;">'
            + '<span style="font-size:11px;font-weight:600;color:' + stCol + ';white-space:nowrap;">' + stTxt + '</span>'
            + '<button class="xcp" data-print="' + esc(r.target_id) + '">Print</button>'
            + '</div></div>'
            + '<div class="xstat xstat4" style="margin-top:9px;padding-top:8px;border-top:1px solid #F1F3F5;">'
            + '<div class="xstat-i"><div class="xkl">Bipados</div><div class="xkv" style="font-size:13px;font-weight:600;color:#111827;">' + scQty + '/' + inQty + '</div></div>'
            + '<div class="xstat-i"><div class="xkl">Final</div><div class="xkv" style="font-size:13px;font-weight:500;color:' + (finQ > 0 ? '#374151' : '#9CA3AF') + ';">' + finQ + '</div></div>'
            + '<div class="xstat-i"><div class="xkl">Missort</div><div class="xkv" style="font-size:13px;font-weight:' + (msrtQ > 0 ? '600' : '500') + ';color:' + (msrtQ > 0 ? '#D92D20' : '#9CA3AF') + ';">' + msrtQ + '</div></div>'
            + '<div class="xstat-i"><div class="xkl">Faltantes</div><div class="xkv" style="font-size:13px;font-weight:' + (missQ > 0 ? '600' : '500') + ';color:' + (missQ > 0 ? '#D92D20' : '#9CA3AF') + ';">' + missQ + '</div></div>'
            + '</div>'
            + '<div class="xmt" style="font-size:11px;color:#6B7280;margin-top:7px;">'
            + (r.validation_operator ? esc(r.validation_operator) + ' &middot; ' + ftm(r.validation_start_time) + '-' + ftm(r.validation_end_time) : 'Sem operador')
            + ((r.rr_pickup_qty || 0) > 0 ? ' &middot; RR Pickup: ' + r.rr_pickup_qty : '')
            + ((r.duplicate_qty || 0) > 0 ? ' &middot; Dup: <span style="color:#D92D20;font-weight:600;">' + r.duplicate_qty + '</span>' : '')
            + '</div>'
            + (r.revalidation_operator || r.revalidation_count || r.revalidated_count ? '<div class="xmt" style="font-size:11px;color:#6B7280;margin-top:2px;">Reval (' + (r.revalidation_count || r.revalidated_count || 0) + 'x): ' + esc(r.revalidation_operator || '-') + '</div>' : '')
            + '</div>';
        });
        h += '</div>';
      }
      h += renderPager('r', curP, pageCount, pagerTotal, S.rGo);
    } else {
      var d = S.tv || S.r || {};
      var totInit = d.total_qty != null ? d.total_qty : (d.initial_qty || 0);
      var scanned = d.scanned_qty != null ? d.scanned_qty : (d.scanned_parcel_qty || 0);
      var totFin = d.total_final_qty != null ? d.total_final_qty : (d.final_qty || 0);
      var deliv = d.total_final_normal_qty != null ? d.total_final_normal_qty : totFin;
      var rrPick = d.total_final_rr_pickup_qty != null ? d.total_final_rr_pickup_qty : (d.rr_pickup_qty || 0);
      var dup = d.duplicate_qty || 0;
      var mis = d.missort_qty || 0;
      var miss = d.missing_qty != null ? d.missing_qty : S.mt;
      var si = stInfo(rSt(d));
      var scClD = (totInit > 0 && scanned >= totInit) ? 'cok' : (scanned > 0 ? 'cpr' : 'cmut');

      h += '<div class="xc">'
        + '<div class="xrw" style="margin-bottom:8px;">'
        + '<div style="display:flex;align-items:center;gap:6px;min-width:0;"><span style="font-size:15px;font-weight:600;color:#111827;letter-spacing:-0.01em;">' + esc(d.target_id) + '</span><span class="xg gnt">' + esc(d.binding_entity || '-') + '</span></div>'
        + '<div style="display:flex;gap:6px;align-items:center;"><span class="xg g' + si[1] + '">' + si[0] + '</span><button class="xb" data-print="' + esc(d.target_id) + '" style="min-height:30px;padding:4px 10px;font-size:12px;">Print</button></div></div>'
        + '<div class="xkv-row"><span class="xkv-k">Driver</span><span class="xkv-v">' + esc(d.driver_name || '-') + '</span></div>'
        + '<div class="xkv-row"><span class="xkv-k">Placa / Doca</span><span class="xkv-v">' + esc(d.occupied_vehicle_number || '-') + ' &bull; ' + esc(d.occupied_dock_name || '-') + '</span></div>'
        + '<div class="xkv-row"><span class="xkv-k">Operador</span><span class="xkv-v">' + esc(d.validation_operator || '-') + ' <span style="color:#858C97;font-weight:400;">(' + ftm(d.validation_start_time) + ' - ' + ftm(d.validation_end_time) + ')</span></span></div>'
        + '<div class="xstat xstat4">'
        + '<div class="xstat-i"><div class="xkl">Initial</div><div class="xkv ' + (totInit > 0 ? '' : 'cmut') + '">' + totInit + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Scanned</div><div class="xkv ' + scClD + '">' + scanned + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Final</div><div class="xkv ' + (totFin > 0 ? '' : 'cmut') + '">' + totFin + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Delivery</div><div class="xkv ' + (deliv > 0 ? '' : 'cmut') + '">' + deliv + '</div></div>'
        + '</div>'
        + '<div class="xstat xstat4">'
        + '<div class="xstat-i"><div class="xkl">RR Pickup</div><div class="xkv ' + (rrPick > 0 ? '' : 'cmut') + '">' + rrPick + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Duplicated</div><div class="xkv ' + (dup > 0 ? 'cwn' : 'cmut') + '">' + dup + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Mis-sorted</div><div class="xkv ' + (mis > 0 ? 'cvt' : 'cmut') + '">' + mis + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Missing</div><div class="xkv ' + (miss > 0 ? 'cer' : 'cmut') + '">' + miss + '</div></div>'
        + '</div>'
        + '</div>';

      var aaLoaded = S.aaAtId === d.target_id && !S.aaLd && !S.aaErr;
      var aaBadge = S.aaLd && S.aaAtId === d.target_id ? '...' : (aaLoaded ? String(S.aaList.length) : '');
      h += '<div class="xsg">'
        + '<div class="xsgb ' + (S.pt === 'S' ? 'on' : '') + '" data-pt="S">Scanned (' + S.st + ')</div>'
        + '<div class="xsgb ' + (S.pt === 'M' ? 'on' : '') + '" data-pt="M">Missing / Error (<span class="' + (S.mt > 0 ? 'cer' : '') + '" style="' + (S.mt > 0 ? 'font-weight:600;' : '') + '">' + S.mt + '</span>)</div>'
        + '<div class="xsgb ' + (S.pt === 'A' ? 'on' : '') + '" data-pt="A">Divergência' + (aaBadge ? ' (<span class="' + (aaLoaded && S.aaList.length > 0 ? 'cer' : '') + '" style="' + (aaLoaded && S.aaList.length > 0 ? 'font-weight:600;' : '') + '">' + aaBadge + '</span>)' : '') + '</div></div>';

      if (S.pt === 'A') {
        h += '<div class="xin-row">'
          + '<input class="xin" id="sxpq" placeholder="Filtrar ou consultar BR..." value="' + esc(S.pq) + '" style="margin:0;flex:1;">'
          + '<button class="xb" id="sxaa-ref" style="min-height:38px;padding:0 12px;font-size:12.5px;">Atualizar</button></div>';

        if (S.aaLd && S.aaAtId === d.target_id) {
          h += '<div class="xc" style="text-align:center;color:#525866;padding:20px 12px;">Comparando Delivery Assignment com Gestão Audit...</div>';
        } else if (S.aaErr && S.aaAtId === d.target_id) {
          h += '<div class="xc" style="color:#B91C1C;border-color:#FECACA;background:#FEF2F2;">Erro ao consultar Delivery Assignment: ' + esc(S.aaErr) + '</div>';
        } else if (!aaLoaded) {
          h += '<div class="xc" style="text-align:center;color:#858C97;padding:20px 12px;">Toque em Atualizar para comparar esta AT.</div>';
        } else {
          var aaTone = S.aaList.length > 0 ? 'cer' : 'cok';
          h += '<div class="xc" style="padding:10px 12px;margin-bottom:8px;">'
            + '<div class="xstat" style="grid-template-columns:repeat(3,1fr);margin-top:0;padding-top:0;border-top:0;">'
            + '<div class="xstat-i"><div class="xkl">Delivery (Assigned)</div><div class="xkv">' + S.aaDelivTotal + '</div></div>'
            + '<div class="xstat-i"><div class="xkl">Audit (OK / ADD)</div><div class="xkv">' + S.aaAuditValid + '</div></div>'
            + '<div class="xstat-i"><div class="xkl">Divergência</div><div class="xkv ' + aaTone + '">' + S.aaList.length + '</div></div>'
            + '</div>'
            + (S.aaSync ? '<div style="margin-top:6px;font-size:11px;color:#858C97;text-align:right;font-variant-numeric:tabular-nums;">Atualizado ' + esc(S.aaSync) + '</div>' : '')
            + '</div>';

          var aaq = S.pq.trim().toLowerCase();
          var aaShown = S.aaList.filter(function (o) { return !aaq || (o.shipment_id || '').toLowerCase().indexOf(aaq) >= 0; });
          if (S.aaList.length === 0) {
            h += '<div class="xc" style="text-align:center;color:#047857;padding:18px 12px;font-weight:500;">Nenhum BR pendente de remoção nesta AT.</div>';
          } else {
            h += '<div style="display:flex;gap:8px;margin-bottom:8px;">'
              + '<button class="xb" id="sxaa-cpall" style="flex:1;min-height:38px;font-size:12.5px;">Copiar todos (' + S.aaList.length + ')</button>'
              + '<button class="xb xbo" data-aa-qr="' + esc(aaShown[0] ? aaShown[0].shipment_id : S.aaList[0].shipment_id) + '" style="min-height:38px;padding:0 14px;font-size:12.5px;">Abrir QR</button>'
              + '</div>';
            if (!aaShown.length) {
              h += '<div class="xc" style="text-align:center;color:#858C97;">Nenhum BR encontrado no filtro.</div>';
            } else {
              h += '<div class="xlist">';
              aaShown.forEach(function (o) {
                var asi = aaStatusInfo(o);
                var jTxt = o.journey_type === 2 ? 'Return' : 'Forward';
                h += '<div class="xrow tp" data-br="' + esc(o.shipment_id) + '">'
                  + '<div class="xrw">'
                  + '<span class="xbr-id" data-cp="' + esc(o.shipment_id) + '" title="Copiar BR">' + esc(o.shipment_id) + ' <span style="color:#858C97;">' + svgCopy + '</span></span>'
                  + '<div style="display:flex;gap:6px;align-items:center;">'
                  + '<span class="xg g' + asi[1] + '">' + esc(asi[0]) + '</span>'
                  + '<button type="button" class="xcp" data-aa-qr="' + esc(o.shipment_id) + '" style="font-weight:600;color:#111827;">QR</button>'
                  + '<span class="xlink">View</span></div>'
                  + '</div>'
                  + '<div class="xmt">' + (o.sequence != null ? ('Seq ' + esc(o.sequence) + ' &bull; ') : '') + jTxt + (o.ops_info ? (' &bull; ' + esc(o.ops_info)) : '') + '</div>'
                  + '</div>';
              });
              h += '</div>';
            }
          }
        }
      } else {
        h += '<div class="xin-row">'
          + '<input class="xin" id="sxpq" placeholder="Filtrar BR na conferência..." value="' + esc(S.pq) + '" style="margin:0;flex:1;">'
          + '<button class="xb" id="sxpqcam" aria-label="Câmera">' + svgCam + '</button>'
          + '<button class="xb xbo" id="sxpqgo">Filtrar</button></div>';

        if (S.pt === 'M' && S.ml.length > 0) {
          h += '<button class="xb" id="sxcpall" style="width:100'+P+';margin-bottom:8px;">Copiar todos os ' + S.ml.length + ' BRs em falta</button>';
        }

        var pq = S.pq.trim().toLowerCase(), arr = S.pt === 'S' ? S.sl : S.ml;
        var pks = arr.filter(function (p) { return !pq || (p.shipment_id || '').toLowerCase().indexOf(pq) >= 0; });
        if (!pks.length) {
          h += '<div class="xc" style="text-align:center;color:#858C97;">Nenhum pacote encontrado nesta aba.</div>';
        } else {
          h += '<div class="xlist">';
          pks.forEach(function (p) {
            var pb = parcelBadge(p, d.target_id, S.pt === 'M');
            h += '<div class="xrow tp" data-br="' + esc(p.shipment_id) + '">'
              + '<div class="xrw">'
              + '<span class="xbr-id" data-cp="' + esc(p.shipment_id) + '" title="Copiar BR">' + esc(p.shipment_id) + ' <span style="color:#858C97;">' + svgCopy + '</span></span>'
              + '<div style="display:flex;gap:8px;align-items:center;"><span class="xg g' + pb[1] + '">' + pb[0] + '</span><span class="xlink">View</span></div>'
              + '</div>'
              + (p.next_step_action ? '<div class="xmt">' + esc(p.next_step_action) + '</div>' : '')
              + (p.correct_binding_entity && p.correct_binding_entity !== d.binding_entity ? '<div class="xmt cvt" style="font-weight:500;">Gaiola correta: ' + esc(p.correct_binding_entity) + '</div>' : '')
              + '</div>';
          });
          h += '</div>';
        }
      }
    }
    return h;
  }

  var NON_MOV_CODES = { 574: 1, 575: 1, 646: 1, 647: 1, 648: 1, 650: 1, 651: 1, 652: 1, 751: 1, 847: 1 };
  function isNonMovementEvent(ev) {
    if (!ev) return false;
    var code = Number(ev.status);
    var msg = String(ev.message || '').trim();
    if (code === 1006 && (!msg || msg === '-')) return true;
    if (NON_MOV_CODES[code]) return true;
    var tn = String(ev.tracking_name || trName(ev.status) || '').toLowerCase();
    if (/\beha\b|exception_reason|send_pn_|escalation_ticket|cancel[\s_]*intercept/.test(tn)) return true;
    var lm = msg.toLowerCase();
    if (/\beha\b|offline resolve|cancel er|cancel intercept|all exceptions have been cancelled|exception reason|parcel waiting for eha|eha inbound|eha resolved|ticket submitted/.test(lm)) return true;
    return false;
  }

  function isEahEvent(statusName, msg) {
    var tn = String(statusName || '').toLowerCase();
    var lm = String(msg || '').toLowerCase();
    if (/\beha\b|exception_reason|escalation_ticket|cancel[\s_]*intercept/.test(tn)) return true;
    if (/\beha\b|offline resolve|cancel er|cancel intercept|all exceptions have been cancelled|exception reason|ticket submitted|avaria/.test(lm)) return true;
    return false;
  }

  function eahBadgeClass(statusName, msg) {
    if (!isEahEvent(statusName, msg)) return '';
    var tn = String(statusName || '').toLowerCase();
    var lm = String(msg || '').toLowerCase();
    if (tn.indexOf('cancel') >= 0 || lm.indexOf('cancel') >= 0 || lm.indexOf('all exceptions have been cancelled') >= 0) return 'geah-er';
    if (lm.indexOf('ticket submitted') >= 0 || tn.indexOf('ticket') >= 0) return 'geah-tkt';
    if (tn.indexOf('resolved') >= 0 || lm.indexOf('eha resolved') >= 0 || lm.indexOf('offline resolve') >= 0) return 'geah-ok';
    return 'geah-in';
  }

  function findLatestEahEvent(rawList) {
    var evs = [];
    function walk(arr, parentSt) {
      (arr || []).forEach(function (n) {
        var st = n.station_name || parentSt || '';
        var sName = n.tracking_name || trName(n.status != null ? n.status : n.tracking_status) || '';
        var msg = String(n.message || '').trim();
        if (isEahEvent(sName, msg)) {
          evs.push({
            timestamp: Number(n.timestamp) || 0,
            statusName: sName,
            message: msg,
            operator: n.operator || '',
            station_name: st
          });
        }
        walk(n.children, st);
        walk(n.event_children, st);
      });
    }
    walk(rawList, '');
    if (!evs.length) return null;
    evs.sort(function (a, b) {
      if (b.timestamp !== a.timestamp) return b.timestamp - a.timestamp;
      var score = function (e) {
        var m = e.message.toLowerCase();
        var s = e.statusName.toLowerCase();
        if (m.indexOf('ticket submitted') >= 0) return 4;
        if (s.indexOf('resolved') >= 0) return 3;
        if (s.indexOf('added') >= 0) return 2;
        if (s.indexOf('cancel') >= 0) return 1;
        return 0;
      };
      return score(b) - score(a);
    });
    var latest = evs[0];
    var sameTs = evs.filter(function (e) { return e.timestamp === latest.timestamp; });
    var reasonMsg = '';
    for (var i = 0; i < sameTs.length; i++) {
      var mLow = sameTs[i].message.toLowerCase();
      if (sameTs[i].message && mLow.indexOf('ticket submitted') < 0 && mLow.indexOf('all exceptions') < 0) {
        reasonMsg = sameTs[i].message;
        break;
      }
    }
    var hasTicket = sameTs.some(function (e) { return e.message.toLowerCase().indexOf('ticket submitted') >= 0; });
    var isCancelled = (latest.statusName.toLowerCase().indexOf('cancel') >= 0 || latest.message.toLowerCase().indexOf('cancel') >= 0) && !hasTicket;
    var isResolved = !isCancelled && sameTs.some(function (e) { return e.statusName.toLowerCase().indexOf('resolved') >= 0; });
    var cls = isCancelled ? 'geah-er' : (hasTicket ? 'geah-tkt' : (isResolved ? 'geah-ok' : 'geah-in'));
    var dot = isCancelled ? 'ter' : (hasTicket ? 'twn' : (isResolved ? 'tok' : 'tvt'));
    var label = isCancelled ? 'Cancelado' : (hasTicket ? 'Ticket Enviado' : (isResolved ? 'Resolvido' : 'EHA Aberto'));
    var detail = reasonMsg || latest.message || latest.statusName;
    return {
      ts: latest.timestamp,
      dateStr: latest.timestamp ? fdd(latest.timestamp) : '-',
      timeStr: latest.timestamp ? fts(latest.timestamp) : '-',
      cls: cls,
      dot: dot,
      label: label,
      detail: detail,
      hasTicket: hasTicket,
      op: latest.operator || ''
    };
  }

  function findNewestTrackingEvent(rawList) {
    var best = null;
    var fallback = null;
    function walk(arr, parentStation) {
      (arr || []).forEach(function (n) {
        var st = n.station_name || parentStation || '';
        var ev = {
          timestamp: Number(n.timestamp) || 0,
          status: n.status != null ? n.status : n.tracking_status,
          tracking_name: n.tracking_name || '',
          station_name: st,
          operator: n.operator || '',
          message: n.message || '',
          on_hold_reason: n.on_hold_reason || ''
        };
        if (!fallback || ev.timestamp >= fallback.timestamp) fallback = ev;
        if (!isNonMovementEvent(ev) && (!best || ev.timestamp >= best.timestamp)) best = ev;
        walk(n.children, st);
        walk(n.event_children, st);
      });
    }
    walk(rawList, '');
    return best || fallback;
  }

  function cleanMovOp(raw) {
    var s = String(raw || '').trim();
    if (!s || s === '-') return '';
    var low = s.toLowerCase();
    if (low === 'system' || low === 'sys' || low === 'spx@shopee.com') return 'Sistema SPX';
    if (low.indexOf('admin(dynamic routing)') >= 0) return 'Roteirização Automática';
    return s;
  }

  function analyzeLastMovement(ev, fallbackStation, isFlutuante, missTs, missSt, missOp, missMsg) {
    if (isFlutuante && missTs) {
      return {
        ts: missTs,
        dateStr: fdd(missTs),
        timeStr: fts(missTs),
        rel: relTime(missTs),
        title: 'Marcado como Missing (Flutuante)',
        statusCode: 'Missing',
        tone: 'er',
        station: missSt || fallbackStation || '-',
        at: '', to: '', lh: '', pt: '', staging: '', driver: '', driverId: '', phone: '',
        op: cleanMovOp(missOp),
        rawMsg: missMsg || '',
        isFallback: false
      };
    }
    if (!ev) return null;
    var msg = String(ev.message || '');
    var lowMsg = msg.toLowerCase();
    var rawSt = String(ev.tracking_name || trName(ev.status) || '');
    var lowSt = rawSt.toLowerCase();
    var stCode = (rawSt && rawSt.indexOf('Status ') !== 0) ? rawSt : '';

    var atM = msg.match(/\b(AT[0-9A-Z]{6,})\b/i);
    var toM = msg.match(/\b((?:SP)?TO[0-9A-Z]{6,})\b/i);
    var lhM = msg.match(/\b(LT[0-9A-Z]{6,})\b/i);
    var ptM = msg.match(/\b(PT[0-9A-Z]{6,})\b/i);
    var stgM = msg.match(/\[((?:IBS|OBS)-[0-9A-Z]+)\]\s*([A-Z0-9-]+)/i);
    var dstM = msg.match(/(?:transporting|transported)\s+to\s+\[([^\]]+)\]/i);
    var drvFullM = msg.match(/Driver:\s*([^,\n]+)/i);
    var drvRaw = drvFullM ? drvFullM[1].trim() : '';
    var driverId = '';
    var driver = '';
    if (drvRaw) {
      var idM = drvRaw.match(/^\[([^\]]+)\]\s*(.*)$/);
      if (idM) {
        driverId = idM[1].trim();
        driver = idM[2].trim();
      } else {
        driver = drvRaw.replace(/^\[|\]$/g, '').trim();
      }
    }
    var phM = msg.match(/Driver contact:\s*([0-9+()\-\s]+)/i);
    var isDriverEv = !!(driver || driverId || phM || lowMsg.indexOf('taken by courier') >= 0 || lowSt.indexOf('delivering') >= 0 || ev.status === 2);

    var rawOpStr = String(ev.operator || '').trim();
    if (isDriverEv && (!driverId || !driver)) {
      var opIdM = rawOpStr.match(/^\[([^\]]+)\]\s*(.*)$/);
      if (opIdM) {
        if (!driverId) driverId = opIdM[1].trim();
        if (!driver && opIdM[2].trim()) driver = opIdM[2].trim();
      } else if (!driver && rawOpStr && rawOpStr !== '-' && rawOpStr.toLowerCase() !== 'system') {
        driver = rawOpStr;
      }
    }
    if (driverId && driver && driver === driverId) driver = '';

    var op = cleanMovOp(ev.operator);
    if (isDriverEv && (driver || driverId) && op) {
      var oLow = op.toLowerCase(), dLow = driver.toLowerCase();
      if ((dLow && (oLow.indexOf(dLow) >= 0 || dLow.indexOf(oLow) >= 0)) || (driverId && op.indexOf('[' + driverId + ']') >= 0)) {
        op = '';
      }
    }

    var dest = dstM ? dstM[1].trim() : '';
    var title = stCode || (msg && msg !== '-' ? msg : 'Movimentação registrada');
    var tone = stTone(stCode || msg);
    var isFallback = true;

    if (ev.on_hold_reason) {
      title = 'Em espera (OnHold): ' + mapOnHold(ev.on_hold_reason).pt;
      tone = 'er';
      isFallback = false;
    } else if ((lowMsg.indexOf('delivered') >= 0 && lowMsg.indexOf('fail') < 0) || ev.status === 4) {
      title = 'Entregue ao destinatário';
      tone = 'ok';
      isFallback = false;
    } else if (lowMsg.indexOf('taken by courier') >= 0 || lowSt.indexOf('delivering') >= 0 || ev.status === 2) {
      title = 'Saiu para entrega com motorista';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('marked as missing') >= 0 || lowSt === 'missing') {
      title = 'Marcado como Missing';
      tone = 'er';
      isFallback = false;
    } else if (lowMsg.indexOf('added into assignment task') >= 0 || lowMsg.indexOf('adding into assignment task') >= 0) {
      title = 'Alocado na rota de entrega (AT)';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('assigned to assignment task') >= 0) {
      title = 'Atribuído à tarefa de coleta/rota';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('arrived at delivery hub') >= 0 || lowSt.indexOf('lmhub_received') >= 0) {
      title = 'Recebido no LM Hub';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('arrived at sorting center') >= 0 || lowSt.indexOf('soc_received') >= 0) {
      title = 'Recebido no Sorting Center (SoC)';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('unloaded at') >= 0) {
      title = 'Descarregado no destino';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('unloading at') >= 0) {
      title = 'Em descarregamento';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('arrived at') >= 0 && lowMsg.indexOf('linehaul') >= 0) {
      title = 'Chegada de viagem Linehaul';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('transported to') >= 0) {
      title = 'Transferência concluída' + (dest ? ' para ' + dest : '');
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('transporting to') >= 0) {
      title = 'Em trânsito (Linehaul)' + (dest ? ' para ' + dest : '');
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('added into lh task') >= 0 || lowMsg.indexOf('adding into lh task') >= 0) {
      title = 'Carregado em viagem Linehaul';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('packed into to') >= 0 || lowMsg.indexOf('packing into to') >= 0) {
      title = 'Ensacado / alocado na TO';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('placed in inbound staging') >= 0) {
      title = 'Alocado no staging de entrada (IB)';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('placed in ob staging') >= 0) {
      title = 'Alocado no staging de saída (OB)';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('detached from') >= 0) {
      title = 'Retirado da área de staging';
      tone = 'nt';
      isFallback = false;
    } else if (lowMsg.indexOf('picked up') >= 0) {
      title = 'Coletado pelo motorista';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('drop-off') >= 0 || lowMsg.indexOf('dropoff') >= 0) {
      title = 'Recebido no ponto de coleta (Drop-off)';
      tone = 'pr';
      isFallback = false;
    } else if (lowMsg.indexOf('order has been created') >= 0) {
      title = 'Pedido criado';
      tone = 'nt';
      isFallback = false;
    } else if (lowSt.indexOf('return') >= 0 || lowMsg.indexOf('return') >= 0) {
      title = 'Em processo de devolução (Return)';
      tone = 'wn';
      isFallback = false;
    } else if (lowSt.indexOf('cancel') >= 0 || lowMsg.indexOf('cancel') >= 0 || lowSt.indexOf('lost') >= 0 || lowSt.indexOf('damag') >= 0) {
      tone = 'er';
    }

    return {
      ts: ev.timestamp || 0,
      dateStr: ev.timestamp ? fdd(ev.timestamp) : '-',
      timeStr: ev.timestamp ? fts(ev.timestamp) : '-',
      rel: ev.timestamp ? relTime(ev.timestamp) : '',
      title: title,
      statusCode: stCode,
      tone: tone,
      station: ev.station_name || fallbackStation || '-',
      at: atM ? atM[1].toUpperCase() : '',
      to: toM ? toM[1].toUpperCase() : '',
      lh: lhM ? lhM[1].toUpperCase() : '',
      pt: ptM ? ptM[1].toUpperCase() : '',
      staging: stgM ? (stgM[1].toUpperCase() + ' ' + stgM[2]) : '',
      driver: driver,
      driverId: driverId,
      phone: phM ? phM[1].trim() : '',
      op: op,
      rawMsg: (msg && msg !== '-') ? msg : '',
      isFallback: isFallback
    };
  }

  function renderPathStepper(arr, curId, curName) {
    var nodes = (arr || []).filter(function (st) { return st && st.station_name; });
    if (!nodes.length) return '<div class="xmt">-</div>';
    var h = '<div class="xstp">';
    nodes.forEach(function (st) {
      var nm = String(st.station_name || '');
      var isCur = (curId && Number(st.station_id) === Number(curId)) || (curName && nm === curName);
      h += '<div class="xstp-it' + (isCur ? ' cur' : '') + '">'
        + '<div class="xstp-rl"><div class="xstp-ln"></div><div class="xstp-dt"></div></div>'
        + '<div class="xstp-nm">' + esc(nm) + (isCur ? ' <span class="xstp-cur">Atual</span>' : '') + '</div>'
        + '</div>';
    });
    return h + '</div>';
  }

  function renderOrderPathStepper(origPath, actPath, retPath, curId, curName, pathDiverged, fbChain) {
    var secs = [];
    if (actPath && actPath.length) {
      secs.push({
        label: origPath && origPath.length && pathDiverged ? 'Actual Order Path' : 'Order Path',
        badge: pathDiverged ? '<span class="xg gwn">Rota Alterada</span>' : '',
        arr: actPath
      });
      if (pathDiverged && origPath && origPath.length) {
        secs.push({ label: 'Origin Order Path', badge: '', arr: origPath });
      }
    } else if (origPath && origPath.length) {
      secs.push({ label: 'Origin Order Path', badge: '', arr: origPath });
    } else if (fbChain && fbChain.length) {
      secs.push({ label: 'Trajeto Previsto', badge: '', arr: fbChain });
    }
    if (retPath && retPath.length) {
      secs.push({ label: 'Return Order Path', badge: '<span class="xg gwn">Retorno</span>', arr: retPath });
    }
    if (!secs.length) return '<div class="xmt">Trajeto não informado para este pacote.</div>';
    return secs.map(function (sec, idx) {
      return '<div class="xstp-sec"' + (idx > 0 ? ' style="margin-top:10px;padding-top:10px;border-top:1px solid #EAECEF;"' : '') + '>'
        + '<div class="xpath-lbl"><span>' + sec.label + '</span>' + sec.badge + '</div>'
        + renderPathStepper(sec.arr, curId, curName)
        + '</div>';
    }).join('');
  }

  function renderOrder() {
    var h = '<div class="xin-row">'
      + '<div style="position:relative;flex:1;display:flex;align-items:center;">'
      + '<input class="xin" id="sxbr" placeholder="Digite ou escaneie o BR..." value="' + esc(S.brIn) + '" style="margin:0;flex:1;padding-right:32px;">'
      + '<button id="sxbrclear" type="button" aria-label="Limpar" style="position:absolute;right:8px;border:0;background:#EAECEF;color:#555555;width:22px;height:22px;border-radius:99px;font-size:12px;font-weight:700;cursor:pointer;display:' + (S.brIn ? 'flex' : 'none') + ';align-items:center;justify-content:center;padding:0;line-height:1;">&#10005;</button>'
      + '</div>'
      + '<button class="xb" id="sxbrcam" aria-label="Câmera">' + svgCam + '</button>'
      + '<button class="xb xbo" id="sxbrgo">Buscar</button></div>';

    if (S.brRecent.length) {
      h += '<div class="xps">';
      S.brRecent.forEach(function (b) { h += '<div class="xp ' + (S.brId === b ? 'on' : '') + '" data-brr="' + esc(b) + '">' + esc(b) + '</div>'; });
      h += '</div>';
    }
    if (!S.brId && !S.ld) {
      return h + '<div class="xc" style="text-align:center;padding:24px;color:#8C8C8C;">Digite ou escaneie qualquer <b>BR</b> para consultar Status, Última Movimentação, Caminho, SKU e OnHolds LM.</div>';
    }
    if (S.ld) return h + '<div class="xc" style="text-align:center;padding:24px;color:#8C8C8C;">Carregando dados do pacote...</div>';

    var inf = S.brInfo || {}, bi = inf.basic_info || {}, fi = inf.forward_info || {}, si = inf.seller_info || {}, trk = S.brTrack || {};
    var trd = S.brTrade || {}, buyer = trd.buyer_info || {}, sellerT = trd.seller_info || {}, skus = trd.sku_list || [];
    var stCode = trk.display_status != null ? trk.display_status : bi.status;
    var stTxt = (S.statusMap && S.statusMap[stCode]) ? trName(stCode) : ((S.brEha && S.brEha.order_basic_rsp && S.brEha.order_basic_rsp.order_status) || ordName(stCode));
    var tn = stTone(stTxt);
    var rawList = (trk.tracking_list || []).slice();
    var lastMove = findNewestTrackingEvent(rawList);

    var missInfo = trk.missing_tag_info || {};
    var missNode = null;
    (function findMiss(arr) {
      (arr || []).forEach(function (n) {
        var nm = String(n.tracking_name || trName(n.status != null ? n.status : n.tracking_status) || '').toLowerCase();
        var msg = String(n.message || '').toLowerCase();
        if (nm === 'missing' || msg.indexOf('marked as missing') >= 0) {
          if (!missNode || (n.timestamp || 0) >= (missNode.timestamp || 0)) missNode = n;
        }
        findMiss(n.children);
        findMiss(n.event_children);
      });
    })(rawList);
    var isMissingTag = !!(missInfo.tag || missInfo.tag_text || missInfo.is_missing || missInfo.missing_time || missNode || String(stTxt || '').toLowerCase().indexOf('missing') >= 0);
    var missTs = missInfo.missing_time || missInfo.update_time || (missNode && missNode.timestamp) || 0;
    var missSt = missInfo.missing_station_name || missInfo.station_name || (missNode && missNode.station_name) || bi.current_station_name || '-';
    var missOp = missInfo.operator || (missNode && missNode.operator) || '';
    var physAfterMiss = null;
    if (isMissingTag && missTs) {
      (function findPhys(arr, parentSt) {
        (arr || []).forEach(function (n) {
          var ts = n.timestamp || 0;
          var stNm = n.station_name || parentSt || '';
          if (ts > missTs) {
            var stCodeN = n.status != null ? n.status : n.tracking_status;
            var nm = String(n.tracking_name || trName(stCodeN) || '').toLowerCase();
            var msg = String(n.message || '').toLowerCase();
            var isPool = nm.indexOf('collection_pool') >= 0 || nm.indexOf('collection pool') >= 0 || msg.indexOf('collection pool') >= 0;
            var isMissEv = nm === 'missing' || msg.indexOf('marked as missing') >= 0;
            var evObj = { status: stCodeN, tracking_name: n.tracking_name, message: n.message };
            if (!isPool && !isMissEv && !isNonMovementEvent(evObj)) {
              if (!physAfterMiss || ts >= (physAfterMiss.timestamp || 0)) {
                physAfterMiss = { timestamp: ts, status: n.status, tracking_name: n.tracking_name, station_name: stNm, operator: n.operator, message: n.message, on_hold_reason: n.on_hold_reason };
              }
            }
          }
          findPhys(n.children, stNm);
          findPhys(n.event_children, stNm);
        });
      })(rawList, '');
    }
    var isFlutuante = isMissingTag && !physAfterMiss;
    var missAging = '';
    if (missTs) {
      var diffH = Math.max(0, Math.floor((Date.now() / 1000 - missTs) / 3600));
      missAging = diffH >= 24 ? (Math.floor(diffH / 24) + 'd ' + (diffH % 24) + 'h') : (diffH + 'h');
    }
    var oh = analyzeOnHolds(rawList, S.brEha, S.brRec);

    var bState = S.brSens.buyer_addr_state || buyer.buyer_addr_state || '-';
    var bCity = S.brSens.buyer_addr_city || buyer.buyer_addr_city || '-';
    var bNeigh = S.brSens.buyer_addr_district || S.brSens.buyer_addr_town || buyer.buyer_addr_district || buyer.buyer_addr_town || '-';

    var curStation = bi.current_station_name || (lastMove && lastMove.station_name) || bi.station_name || '-';
    var evForLast = (isMissingTag && physAfterMiss) ? physAfterMiss : lastMove;
    var mv = analyzeLastMovement(evForLast, curStation, isFlutuante, missTs, missSt, missOp, missNode && missNode.message);
    var lastEah = findLatestEahEvent(rawList);

    // Caminhos do pacote (Origin / Actual / Return Order Path)
    var origPath = Array.isArray(bi.origin_order_path) ? bi.origin_order_path : [];
    var actPath = (Array.isArray(bi.update_order_path) && bi.update_order_path.length)
      ? bi.update_order_path
      : ((Array.isArray(bi.modified_origin_order_path) && bi.modified_origin_order_path.length) ? bi.modified_origin_order_path : origPath);
    var retPath = (Array.isArray(bi.update_return_order_path) && bi.update_return_order_path.length)
      ? bi.update_return_order_path
      : (Array.isArray(bi.return_order_path) ? bi.return_order_path : []);
    var pathSig = function (arr) {
      return (arr || []).map(function (s) { return s && (s.station_id || s.station_name); }).filter(Boolean).join('>');
    };
    var pathDiverged = !!(origPath.length && actPath.length && pathSig(origPath) !== pathSig(actPath));
    var fbChain = (!origPath.length && !actPath.length)
      ? [bi.pick_up_station_name, curStation, fi.dest_site_name || bi.station_name].filter(function (v, i, a) {
          return v && v !== '-' && a.indexOf(v) === i;
        }).map(function (v) { return { station_name: v }; })
      : [];
    var pathPreviewArr = actPath.length ? actPath : (origPath.length ? origPath : fbChain);
    var pathNodes = pathPreviewArr.filter(function (st) { return st && st.station_name; });

    // Card Principal (Swiss / SPX Enterprise)
    h += '<div class="xc">'
      + '<div class="xrw" style="padding-bottom:8px;border-bottom:1px solid #EAECEF;margin-bottom:4px;">'
      + '<span class="xbr-id" data-cp="' + esc(S.brId) + '" style="font-size:15px;" title="Copiar BR">' + esc(S.brId) + ' <span style="color:#858C97;">' + svgCopy + '</span></span>'
      + '<div style="display:flex;gap:4px;align-items:center;">'
      + (isFlutuante ? '<span class="xg ger">Missing</span>' : '')
      + '<span class="xg g' + tn + '">' + esc(stTxt) + '</span></div></div>'
      + (isFlutuante ? '<div style="margin:6px 0 4px;padding:8px 10px;border-radius:6px;background:#FEF2F2;border:1px solid #FCA5A5;color:#111827;font-size:12px;">'
        + '<div class="xrw"><span style="font-weight:600;color:#B91C1C;">Missing Flutuante</span>' + (missAging ? '<span class="xg ger">Aging: ' + missAging + '</span>' : '') + '</div>'
        + (missTs ? '<div style="margin-top:3px;color:#525866;">Momento: <span style="color:#111827;font-weight:500;">' + fdt(missTs) + '</span></div>' : '')
        + '<div style="color:#525866;">Station: <span style="color:#111827;font-weight:500;">' + esc(missSt) + '</span>' + (missOp ? ' &bull; Op: <span style="color:#111827;font-weight:500;">' + esc(missOp) + '</span>' : '') + '</div>'
        + '</div>' : '');

    // Bloco estruturado: Ultima Movimentacao (sem tintas ou pill-chips)
    if (mv) {
      var movLines = [];
      if (mv.at) movLines.push({ k: 'AT', v: '<span class="xcopy-val" data-cp="' + esc(mv.at) + '" title="Copiar AT">' + esc(mv.at) + ' ' + svgCopy + '</span>' });
      if (mv.to) movLines.push({ k: 'TO', v: '<span class="xcopy-val" data-cp="' + esc(mv.to) + '" title="Copiar TO">' + esc(mv.to) + ' ' + svgCopy + '</span>' });
      if (mv.lh) movLines.push({ k: 'Linehaul', v: esc(mv.lh) });
      if (mv.pt) movLines.push({ k: 'Coleta', v: esc(mv.pt) });
      if (mv.staging) movLines.push({ k: 'Staging', v: esc(mv.staging) });
      if (mv.driver || mv.driverId || mv.phone) {
        if (mv.driver) movLines.push({ k: 'Motorista', v: esc(mv.driver) });
        if (mv.driverId) movLines.push({ k: 'ID Motorista', v: '<span class="xcopy-val" data-cp="' + esc(mv.driverId) + '" title="Copiar ID">' + esc(mv.driverId) + ' ' + svgCopy + '</span>' });
        if (mv.phone) movLines.push({ k: 'Telefone', v: '<span class="xcopy-val" data-cp="' + esc(mv.phone) + '" title="Copiar telefone">' + esc(mv.phone) + ' ' + svgCopy + '</span>' });
      }
      if (mv.op) movLines.push({ k: 'Operador', v: esc(mv.op) });

      h += '<div class="xmov-sec">'
        + '<div class="xrw" style="margin-bottom:6px;">'
        + '<span style="font-size:11px;font-weight:500;color:#858C97;text-transform:uppercase;letter-spacing:.35px;">Última Movimentação</span>'
        + '<span style="font-size:11.5px;color:#525866;font-variant-numeric:tabular-nums;">'
        + '<span style="color:#111827;font-weight:500;">' + esc(mv.dateStr) + ' &bull; ' + esc(mv.timeStr) + '</span>'
        + (mv.rel ? ' <span style="color:#858C97;">(' + esc(mv.rel) + ')</span>' : '')
        + '</span></div>'
        + '<div class="xrw" style="gap:8px;align-items:flex-start;">'
        + '<div style="display:flex;align-items:center;gap:7px;flex:1;min-width:0;">'
        + '<span class="xdot t' + mv.tone + '"></span>'
        + '<span class="xmov-ttl">' + esc(mv.title) + '</span>'
        + '</div>'
        + (mv.statusCode && mv.title.toLowerCase().indexOf(mv.statusCode.toLowerCase()) < 0 ? '<span class="xg g' + mv.tone + '">' + esc(mv.statusCode) + '</span>' : '')
        + '</div>';
      if (movLines.length) {
        h += '<div class="xmov-meta">';
        movLines.forEach(function (ml) {
          h += '<div class="xmov-line"><span class="xmov-k">' + ml.k + '</span><span class="xmov-v">' + ml.v + '</span></div>';
        });
        h += '</div>';
      }
      if (mv.isFallback && mv.rawMsg && mv.rawMsg !== mv.title) {
        h += '<div style="margin-top:6px;font-size:11px;color:#6B7280;line-height:1.35;word-break:break-word;">' + esc(mv.rawMsg) + '</div>';
      }
      h += '</div>';
    }

    if (lastEah) {
      h += '<div class="xmov-sec" style="margin-top:8px;">'
        + '<div class="xrw" style="margin-bottom:4px;">'
        + '<span style="font-size:11.5px;font-weight:600;color:#525866;">Status EAH</span>'
        + '<span style="font-size:11.5px;color:#525866;font-variant-numeric:tabular-nums;">'
        + esc(lastEah.dateStr) + ' ' + esc(lastEah.timeStr)
        + '</span></div>'
        + '<div class="xrw" style="gap:8px;align-items:center;">'
        + '<span class="xmov-ttl" style="font-size:13px;flex:1;min-width:0;">' + esc(lastEah.detail) + (lastEah.hasTicket && lastEah.detail.toLowerCase().indexOf('ticket submitted') < 0 ? ' - Ticket Submitted' : '') + '</span>'
        + '<span class="xg ' + lastEah.cls + '" style="flex-shrink:0;">' + esc(lastEah.label) + '</span>'
        + '</div>'
        + (lastEah.op ? '<div style="margin-top:3px;font-size:11px;color:#6B7280;">Operador: ' + esc(lastEah.op) + '</div>' : '')
        + '</div>';
    }

    var clusterVal = S.brCluster || sxPickCluster([
      fi.cluster_name, fi.cluster, fi.forward_driver_zone_name, fi.driver_zone_name, fi.zone_name,
      bi.cluster_name, bi.cluster, bi.driver_zone_name
    ]) || '-';
    h += '<div style="margin-top:8px;padding-top:4px;border-top:1px solid #EAECEF;">'
      + (si.shopee_order_sn ? '<div class="xkv-row"><span class="xkv-k">Order SN</span><span class="xkv-v">' + esc(si.shopee_order_sn) + '</span></div>' : '')
      + '<div class="xkv-row"><span class="xkv-k">Station Atual</span><span class="xkv-v" style="font-weight:600;color:#111827;">' + esc(curStation) + '</span></div>'
      + '<div class="xkv-row"><span class="xkv-k">Destino</span><span class="xkv-v">' + esc(bCity + ' / ' + bState + ' — ' + bNeigh) + '</span></div>'
      + '<div class="xkv-row"><span class="xkv-k">Cluster</span><span class="xkv-v">' + esc(clusterVal) + '</span></div>';

    if (origPath.length || actPath.length || fbChain.length || retPath.length) {
      h += '<div class="xkv-row">'
        + '<span class="xkv-k">Trajeto (Order Path)</span>'
        + '<span class="xkv-v" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end;">'
        + (pathDiverged ? '<span class="xg gwn">Rota Alterada</span>' : '')
        + (retPath.length ? '<span class="xg gwn">Retorno</span>' : '')
        + '<button type="button" class="xcp" id="sxpath-tog">' + (S.brPathOpen ? 'Ocultar trajeto &#9652;' : 'Ver trajeto (' + pathNodes.length + (retPath.length ? '+' + retPath.length : '') + ') &#9662;') + '</button>'
        + '</span></div>';
      if (S.brPathOpen) {
        h += '<div class="xpath-panel">'
          + renderOrderPathStepper(origPath, actPath, retPath, bi.current_station_id, curStation, pathDiverged, fbChain)
          + '</div>';
      }
    }
    h += '</div>';

    // Tentativas de entrega LM
    if (oh.items.length > 0) {
      var lmRecvTs = [];
      rawList.forEach(function (n) {
        if (trName(n.status) === 'LMHub_Received' && n.timestamp) lmRecvTs.push(Number(n.timestamp) || 0);
        (n.children || []).concat(n.event_children || []).forEach(function (c) {
          if (trName(c.status) === 'LMHub_Received' && c.timestamp) lmRecvTs.push(Number(c.timestamp) || 0);
        });
      });
      lmRecvTs.sort(function (a, b) { return a - b; });

      h += '<div style="margin-top:8px;padding-top:7px;border-top:1px solid #EAECEF;">'
        + '<div class="xrw" style="margin-bottom:4px;"><span style="font-size:11.5px;font-weight:600;color:#111827;">Tentativas de Entrega LM (' + oh.totalAttempts + ')</span>'
        + '<span class="xg g' + oh.tone + '" style="font-size:10px;padding:1px 6px;">' + oh.distinctDays + ' dia(s)</span></div>';
      oh.items.forEach(function (it, idx) {
        var recvAfter = 0;
        for (var ri = 0; ri < lmRecvTs.length; ri++) {
          if (lmRecvTs[ri] > (Number(it.ts) || 0)) { recvAfter = lmRecvTs[ri]; break; }
        }
        var dInfo = splitDriverInfo(it.driver);
        var dtShort = it.date ? String(it.date).slice(0, 5) : '';
        var tmShort = it.time ? String(it.time).slice(0, 5) : '';
        var recDtShort = recvAfter ? String(fdd(recvAfter)).slice(0, 5) : '';
        var recTmShort = recvAfter ? String(fts(recvAfter)).slice(0, 5) : '';
        var recTxt = recvAfter ? ((recDtShort === dtShort) ? recTmShort : (recDtShort + ' ' + recTmShort)) : '';

        var metaParts = [];
        if (dInfo.id) metaParts.push('<span class="xcopy-val" data-cp="' + esc(dInfo.id) + '" title="Copiar ID" style="color:#525866;">ID ' + esc(dInfo.id) + '</span>');
        if (it.at && it.at !== '-') metaParts.push('<span class="xcopy-val" data-cp="' + esc(it.at) + '" title="Copiar AT" style="color:#525866;">' + esc(it.at) + '</span>');
        if (recTxt) metaParts.push('<span style="color:#0F7B45;font-weight:500;">Rec. ' + esc(recTxt) + '</span>');

        h += '<div style="padding:4px 0 4px 8px;border-left:3px solid #D92D20;background:#FAFBFC;border-radius:0 4px 4px 0;' + (idx > 0 ? 'margin-top:4px;' : '') + '">'
          + '<div class="xrw" style="gap:6px;align-items:center;">'
          + '<span style="display:inline-flex;align-items:center;gap:5px;min-width:0;color:#111827;font-size:12.5px;font-weight:600;line-height:1.2;">'
          + '<span class="xdot ter" style="width:6px;height:6px;"></span>'
          + esc(it.pt)
          + '</span>'
          + '<span style="font-size:10.5px;color:#858C97;font-variant-numeric:tabular-nums;flex-shrink:0;padding-right:4px;">' + esc(dtShort + (tmShort ? ' ' + tmShort : '')) + '</span>'
          + '</div>'
          + (dInfo.name && dInfo.name !== '-' ? '<div style="font-size:11px;font-weight:500;color:#374151;line-height:1.25;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-right:4px;">' + esc(dInfo.name) + '</div>' : '')
          + (metaParts.length ? '<div style="font-size:10.5px;color:#6B7280;line-height:1.25;margin-top:1px;font-variant-numeric:tabular-nums;display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding-right:4px;">' + metaParts.join('<span style="color:#CBD5E1;">&bull;</span>') + '</div>' : '')
          + '</div>';
      });
      h += '</div>';
    }

    // Produto e quantidade direto no card principal
    if (skus.length > 0) {
      h += '<div style="margin-top:8px;padding-top:8px;border-top:1px solid #EAECEF;">'
        + '<div style="font-size:12px;font-weight:600;color:#111827;margin-bottom:4px;">Produto (' + skus.length + ')</div>';
      skus.forEach(function (k) {
        var sName = S.brSkuNames[k.id] || k.name || k.sku_name || ('SKU #' + (k.id || ''));
        var qty = k.quantity != null ? k.quantity : (k.qty || 1);
        h += '<div class="xrw" style="margin-top:3px;font-size:12px;color:#374151;">'
          + '<span style="flex:1;line-height:1.35;">' + esc(sName) + '</span>'
          + '<span class="xg gnt" style="flex-shrink:0;">Qtd: ' + qty + '</span></div>';
      });
      h += '</div>';
    }
    h += '</div>';

    // Abas
    h += '<div class="xsg">'
      + '<div class="xsgb ' + (S.brTab === 'flow' ? 'on' : '') + '" data-brt="flow">Fluxograma (' + rawList.length + ')</div>'
      + '<div class="xsgb ' + (S.brTab === 'sku' ? 'on' : '') + '" data-brt="sku">Detalhes &amp; Rota</div>'
      + '<div class="xsgb ' + (S.brTab === 'oh' ? 'on' : '') + '" data-brt="oh">OnHolds LM (' + oh.totalAttempts + ')</div>'
      + '<div class="xsgb ' + (S.brTab === 'sla' ? 'on' : '') + '" data-brt="sla">SLA &amp; Log</div></div>';

    if (S.brTab === 'flow') {
      var list = rawList.slice();
      if (S.brRev) list.reverse();
      h += '<div class="xc">'
        + '<div class="xrw" style="margin-bottom:10px;"><div class="xsec">Order Tracking History</div>'
        + '<div style="display:flex;gap:5px;"><button class="xcp" id="sxbexp">' + (S.brAllExp ? 'Recolher' : 'Expandir') + '</button>'
        + '<button class="xcp" id="sxbrev">' + (S.brRev ? '1º &rarr; Último' : 'Último &rarr; 1º') + '</button></div></div>';
      if (!list.length) h += '<div class="xmt">Sem eventos de rastreio.</div>';
      else {
        h += '<div>';
        list.forEach(function (n, idx) {
          var isCurrent = (S.brRev && idx === 0) || (!S.brRev && idx === list.length - 1);
          var rawKids = (n.children || []).concat(n.event_children || []).slice();
          var kids = rawKids.slice();
          if (S.brRev) kids.reverse();
          var disp = n;
          if (isCurrent && rawKids.length && Number(n.status) === 1006) {
            var best = null;
            for (var ki = 0; ki < rawKids.length; ki++) {
              var kc = rawKids[ki];
              if (Number(kc.status) === 1006 && (!kc.message || kc.message === '-')) continue;
              if (!best || (Number(kc.timestamp) || 0) >= (Number(best.timestamp) || 0)) best = kc;
            }
            if (best && (Number(best.timestamp) || 0) >= (Number(n.timestamp) || 0)) disp = best;
          }
          var nId = String(n.id || idx), isOp = S.brAllExp || !!S.brExp[nId];
          var sName = disp.status === 1006 ? '' : trName(disp.status);
          var nTone = isCurrent ? tn : (disp.on_hold_reason ? 'er' : (sName ? stTone(sName) : 'nt'));
          if (sName === 'Delivered' || disp.status === 4) nTone = 'ok';
          var nCls = eahBadgeClass(sName, disp.message) || ('g' + nTone);
          var dispStation = disp.station_name || n.station_name;
          h += '<div class="xtl-row">'
            + '<div class="xtl-tm"><div style="font-size:12px;font-weight:600;color:#222222;">' + fts(disp.timestamp) + '</div><div style="font-size:10.5px;color:#8C8C8C;margin-top:2px;">' + fdd(disp.timestamp) + '</div></div>'
            + '<div class="xtl-rl"><div class="xtl-ln"></div><div class="xtl-dt ' + (isCurrent ? 'cur' : '') + '"></div></div>'
            + '<div class="xtl-bd">'
            + '<div class="xrw">'
            + '<span style="font-size:13px;font-weight:600;color:#222222;">' + esc(dispStation || sName || stTxt) + '</span>'
            + (sName ? '<span class="xg ' + nCls + '">' + esc(sName) + '</span>' : (isCurrent ? '<span class="xg g' + tn + '">' + esc(stTxt) + '</span>' : ''))
            + '</div>'
            + (disp.message && disp.message !== '-' ? '<div class="xmt" style="color:#595959;">' + esc(disp.message) + '</div>' : '')
            + (disp.on_hold_reason ? '<div class="xmt" style="color:#CF1322;font-weight:500;">OnHold: ' + esc(mapOnHold(disp.on_hold_reason).pt) + ' (' + esc(disp.on_hold_reason) + ')</div>' : '')
            + (disp.operator ? '<div class="xmt" style="font-size:11.5px;color:#8C8C8C;">operator: ' + esc(disp.operator) + '</div>' : '');
          if (kids.length) {
            h += '<button class="xcp" data-exp="' + esc(nId) + '" style="margin-top:6px;">' + (isOp ? '&#9662; Ocultar ' + kids.length + ' etapas' : '&#9656; Ver ' + kids.length + ' etapas') + '</button>';
            if (isOp) {
              h += '<div class="xch">';
              kids.forEach(function (c) {
                var cs = trName(c.status);
                var ct = c.on_hold_reason ? 'er' : stTone(cs);
                var cCls = eahBadgeClass(cs, c.message) || ('g' + ct);
                h += '<div class="xchi">'
                  + '<div class="xrw"><span style="font-size:11.5px;font-weight:600;color:#222222;">' + fts(c.timestamp) + ' <span style="color:#8C8C8C;font-weight:400;">' + fdd(c.timestamp) + '</span></span><span class="xg ' + cCls + '">' + esc(cs) + '</span></div>'
                  + (c.message ? '<div style="color:#595959;margin-top:2px;">' + esc(c.message) + '</div>' : '')
                  + (c.operator ? '<div style="color:#8C8C8C;font-size:11px;">operator: ' + esc(c.operator) + '</div>' : '') + '</div>';
              });
              h += '</div>';
            }
          }
          h += '</div></div>';
        });
        h += '</div>';
      }
      h += '</div>';
    } else if (S.brTab === 'sku') {
      var fee = inf.fee_info || {};
      var delInst = (S.brRec && S.brRec.delivery_instruction) || {};
      h += '<div class="xc"><div class="xsec" style="margin-bottom:6px;">SKU &amp; Conteúdo (' + skus.length + ')</div>';
      if (!skus.length) {
        h += '<div class="xmt">Nenhum SKU listado para este pedido.</div>';
      } else {
        skus.forEach(function (k, kidx) {
          var sName = S.brSkuNames[k.id] || k.name || k.sku_name || ('SKU #' + (k.id || ''));
          var qty = k.quantity != null ? k.quantity : (k.qty || 1);
          h += '<div style="padding:8px 0;' + (kidx > 0 ? 'border-top:1px solid #EAECEF;' : '') + '">'
            + '<div class="xrw"><span style="font-size:13px;font-weight:600;color:#111827;flex:1;">' + esc(sName) + '</span><span class="xg gnt">Qtd: ' + qty + '</span></div>'
            + '<div class="xmt">Categoria: <span style="color:#374151;font-weight:500;">' + esc([k.category, k.sub_category, k.sub_sub_category].filter(Boolean).join(' > ') || '-') + '</span></div>'
            + '<div class="xmt">Dimensões: <span style="color:#374151;font-weight:500;">' + (k.length || 0) + 'x' + (k.width || 0) + 'x' + (k.height || 0) + ' cm</span> &bull; Peso: <span style="color:#374151;font-weight:500;">' + (k.item_weight || 0) + ' kg</span></div></div>';
        });
      }
      h += '</div>';

      h += '<div class="xc"><div class="xsec" style="margin-bottom:6px;">Localização de Entrega (Buyer)</div>'
        + '<div class="xkv-row"><span class="xkv-k">Estado</span><span class="xkv-v">' + esc(bState) + '</span></div>'
        + '<div class="xkv-row"><span class="xkv-k">Cidade</span><span class="xkv-v">' + esc(bCity) + '</span></div>'
        + '<div class="xkv-row"><span class="xkv-k">Bairro</span><span class="xkv-v">' + esc(bNeigh) + '</span></div>'
        + '<div class="xkv-row"><span class="xkv-k">CEP</span><span class="xkv-v">' + esc(S.brSens.buyer_addr_zipcode || buyer.buyer_addr_zipcode || '-') + '</span></div>'
        + '<div class="xkv-row"><span class="xkv-k">Cluster / Zona Driver</span><span class="xkv-v">' + esc(clusterVal) + '</span></div>'
        + '<div class="xkv-row"><span class="xkv-k">Sort Codes</span><span class="xkv-v">' + esc([fi.l1_sort_code, fi.l2_sort_code, fi.l3_sort_code].filter(Boolean).join(' &rarr; ') || fi.forward_sort_code || '-') + '</span></div>'
        + '<div class="xkv-row"><span class="xkv-k">Tipo Endereço / Porte</span><span class="xkv-v">' + esc(buyer.buyer_addr_tag_desc || '-') + ' &bull; ' + esc(bi.bulky_type__desc || 'N/A') + '</span></div>'
        + (fee.rounding_shipment_pricing || si.cod_amount ? '<div class="xkv-row"><span class="xkv-k">Frete / COD</span><span class="xkv-v">R$ ' + esc(fee.rounding_shipment_pricing || '0') + ' / R$ ' + esc(si.cod_amount || '0') + '</span></div>' : '')
        + (delInst.remark || delInst.receive_type ? '<div class="xkv-row"><span class="xkv-k">Instrução Entrega</span><span class="xkv-v">' + esc(delInst.remark || delInst.receive_type) + '</span></div>' : '')
        + '</div>';

      h += '<div class="xc"><div class="xsec" style="margin-bottom:8px;">Order Path (Trajeto)</div>'
        + renderOrderPathStepper(origPath, actPath, retPath, bi.current_station_id, curStation, pathDiverged, fbChain)
        + '</div>';

      h += '<div class="xc"><div class="xsec" style="margin-bottom:6px;">Seller &amp; Return Info</div>'
        + '<div class="xkv-row"><span class="xkv-k">Seller</span><span class="xkv-v">' + esc(S.brSens.seller_name || sellerT.seller_name || '-') + '</span></div>'
        + '<div class="xkv-row"><span class="xkv-k">Shop ID</span><span class="xkv-v">' + esc(S.brSens.shop_id || sellerT.shop_id || '-') + '</span></div>'
        + '<div class="xkv-row"><span class="xkv-k">Origem Seller</span><span class="xkv-v">' + esc([S.brSens.seller_addr_city, S.brSens.seller_addr_state].filter(Boolean).join(' / ') || '-') + '</span></div>'
        + '<div class="xkv-row"><span class="xkv-k">Return Station</span><span class="xkv-v">' + esc((inf.return_info && inf.return_info.return_station_name) || '-') + '</span></div>'
        + '<div class="xkv-row"><span class="xkv-k">Sort Return</span><span class="xkv-v">' + esc((inf.return_info && inf.return_info.return_sort_code) || '-') + '</span></div>'
        + '</div>';
    } else if (S.brTab === 'oh') {
      var att = oh.attemptsData || {};
      var ohRecvTs = [];
      rawList.forEach(function (n) {
        if (trName(n.status) === 'LMHub_Received' && n.timestamp) ohRecvTs.push(Number(n.timestamp) || 0);
        (n.children || []).concat(n.event_children || []).forEach(function (c) {
          if (trName(c.status) === 'LMHub_Received' && c.timestamp) ohRecvTs.push(Number(c.timestamp) || 0);
        });
      });
      ohRecvTs.sort(function (a, b) { return a - b; });
      var vBdColor = oh.tone === 'ok' ? '#0F7B45' : (oh.tone === 'er' ? '#D92D20' : (oh.tone === 'wn' ? '#B45309' : '#CBD5E1'));

      h += '<div class="xc">'
        + '<div class="xrw"><div class="xsec">OnHolds de Last Mile (LM)</div><span class="xg g' + oh.tone + '">' + oh.totalAttempts + ' ocorrência(s)</span></div>'
        + '<div style="margin-top:8px;padding:7px 10px;border-left:3px solid ' + vBdColor + ';background:#F8F9FA;border-radius:0 4px 4px 0;font-size:12.5px;color:#111827;font-weight:500;line-height:1.35;">'
        + esc(oh.verdict)
        + '</div>'
        + '<div class="xstat xstat4">'
        + '<div class="xstat-i"><div class="xkl">Tentativas</div><div class="xkv ' + (oh.totalAttempts > 0 ? 'cer' : 'cmut') + '">' + oh.totalAttempts + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Dias Dif.</div><div class="xkv ' + (oh.distinctDays > 0 ? '' : 'cmut') + '">' + oh.distinctDays + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Valid Att.</div><div class="xkv ' + (att.valid_delivery_attempts != null ? '' : 'cmut') + '">' + (att.valid_delivery_attempts != null ? att.valid_delivery_attempts : '-') + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Remaining</div><div class="xkv ' + (att.remaining_delivery_attempts != null ? '' : 'cmut') + '">' + (att.remaining_delivery_attempts != null ? att.remaining_delivery_attempts : '-') + '</div></div>'
        + '</div></div>';

      if (!oh.items.length) {
        h += '<div class="xc" style="text-align:center;color:#858C97;">Nenhum OnHold de Last Mile (LM) registrado.</div>';
      } else {
        oh.items.forEach(function (it, i) {
          var rBadge = it.req === 0 ? ['Não vira Return', 'er'] : (it.req === 1 ? ['1 tent. Return', 'ok'] : (it.req === 3 ? ['3 tent. dias dif.', 'wn'] : ['Verificar', 'nt']));
          var dInfo = splitDriverInfo(it.driver);
          var recvAfter = 0;
          for (var ri = 0; ri < ohRecvTs.length; ri++) {
            if (ohRecvTs[ri] > (Number(it.ts) || 0)) { recvAfter = ohRecvTs[ri]; break; }
          }
          var gapStr = (recvAfter && it.ts) ? fmtDurShort(recvAfter - Number(it.ts)) : '';
          var relStr = it.ts ? relTime(it.ts) : '';
          var cardDot = rBadge[1] === 'er' ? 'ter' : (rBadge[1] === 'ok' ? 'tok' : (rBadge[1] === 'wn' ? 'twn' : ''));
          var seqLabel = (oh.items.length - i) + 'ª tentativa';
          var copySummary = 'OnHold ' + seqLabel + ' (' + S.brId + '): ' + it.pt + ' | ' + it.date + ' ' + it.time
            + (dInfo.name ? ' | Driver: ' + dInfo.name : '')
            + (dInfo.id ? ' [' + dInfo.id + ']' : '')
            + (it.at && it.at !== '-' ? ' | AT: ' + it.at : '')
            + (recvAfter ? ' | Recebido: ' + fdd(recvAfter) + ' ' + fts(recvAfter) : '');

          h += '<div class="xc" style="padding:12px;">'
            + '<div class="xrw" style="align-items:flex-start;gap:8px;padding-bottom:8px;border-bottom:1px solid #EAECEF;">'
            + '<div style="min-width:0;flex:1;">'
            + '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">'
            + '<span class="xdot ' + cardDot + '"></span>'
            + '<span style="font-size:14px;font-weight:600;color:#111827;line-height:1.25;">' + esc(it.pt) + '</span>'
            + '</div>'
            + '<div style="margin-top:3px;font-size:11.5px;color:#858C97;font-variant-numeric:tabular-nums;">'
            + seqLabel + ' &bull; ' + esc(it.type) + ' &bull; ' + it.date + ' às ' + it.time + (relStr ? ' (' + esc(relStr) + ')' : '')
            + '</div>'
            + '</div>'
            + '<span class="xg g' + rBadge[1] + '" style="flex-shrink:0;">' + rBadge[0] + '</span>'
            + '</div>'
            + '<div style="margin-top:4px;">'
            + '<div class="xkv-row"><span class="xkv-k">Motivo Original (SPX)</span><span class="xkv-v" style="font-weight:400;color:#374151;">' + esc(it.raw) + '</span></div>'
            + (dInfo.name && dInfo.name !== '-' ? '<div class="xkv-row"><span class="xkv-k">Motorista</span><span class="xkv-v">' + esc(dInfo.name) + '</span></div>' : '')
            + (dInfo.id ? '<div class="xkv-row"><span class="xkv-k">ID Motorista</span><span class="xkv-v"><span class="xcopy-val" data-cp="' + esc(dInfo.id) + '" title="Copiar ID">' + esc(dInfo.id) + ' ' + svgCopy + '</span></span></div>' : '')
            + (it.phone ? '<div class="xkv-row"><span class="xkv-k">Telefone</span><span class="xkv-v"><span class="xcopy-val" data-cp="' + esc(it.phone) + '" title="Copiar telefone">' + esc(it.phone) + ' ' + svgCopy + '</span></span></div>' : '')
            + (it.at && it.at !== '-' ? '<div class="xkv-row"><span class="xkv-k">Rota (AT)</span><span class="xkv-v"><span class="xcopy-val" data-cp="' + esc(it.at) + '" title="Copiar AT">' + esc(it.at) + ' ' + svgCopy + '</span></span></div>' : '')
            + (it.station ? '<div class="xkv-row"><span class="xkv-k">Station</span><span class="xkv-v">' + esc(it.station) + '</span></div>' : '')
            + '<div class="xkv-row"><span class="xkv-k">Recebido no Hub</span><span class="xkv-v" style="font-variant-numeric:tabular-nums;' + (recvAfter ? 'color:#0F7B45;' : 'color:#858C97;font-weight:400;') + '">'
            + (recvAfter ? (fdd(recvAfter) + ' ' + fts(recvAfter) + (gapStr ? ' <span style="color:#6B7280;font-weight:400;">(após ' + esc(gapStr) + ')</span>' : '')) : 'Sem recebimento posterior')
            + '</span></div>'
            + (it.message && it.message !== it.raw && it.message !== '-' ? '<div class="xkv-row"><span class="xkv-k">Detalhe do Evento</span><span class="xkv-v" style="font-weight:400;color:#4B5563;max-width:65' + P + ';">' + esc(it.message) + '</span></div>' : '')
            + (it.photos && it.photos.length ? '<div class="xkv-row"><span class="xkv-k">Evidências</span><span class="xkv-v">' + it.photos.length + ' foto(s) anexada(s)</span></div>' : '')
            + '</div>'
            + '<div style="display:flex;justify-content:flex-end;margin-top:8px;padding-top:8px;border-top:1px solid #EAECEF;">'
            + '<button type="button" class="xcp" data-cp="' + esc(copySummary) + '">Copiar resumo</button>'
            + '</div>'
            + '</div>';
        });
      }

      var epList = (S.brEpooh && S.brEpooh.on_hold_list) || [];
      if (epList.length) {
        h += '<div class="xc"><div class="xsec" style="margin-bottom:8px;">Validação EPOOH (' + epList.length + ')</div>';
        epList.forEach(function (ep, eidx) {
          h += '<div style="' + (eidx > 0 ? 'margin-top:10px;padding-top:10px;border-top:1px solid #EAECEF;' : '') + '">'
            + (epList.length > 1 ? '<div style="font-size:11px;font-weight:600;color:#6B7280;margin-bottom:4px;text-transform:uppercase;letter-spacing:.3px;">Registro #' + (eidx + 1) + '</div>' : '')
            + '<div class="xkv-row"><span class="xkv-k">Localização</span><span class="xkv-v">' + esc(ep.location || '-') + '</span></div>'
            + '<div class="xkv-row"><span class="xkv-k">Recebedor</span><span class="xkv-v">' + esc(ep.recipient || '-') + '</span></div>'
            + '<div class="xkv-row"><span class="xkv-k">Distância</span><span class="xkv-v">' + esc(ep.distance || '-') + '</span></div>'
            + '<div class="xkv-row"><span class="xkv-k">AWB / Pacote / Qualidade</span><span class="xkv-v">' + esc(ep.awb || '-') + ' / ' + esc(ep.parcel || '-') + ' / ' + esc(ep.quality || '-') + '</span></div>'
            + '</div>';
        });
        h += '</div>';
      }
    } else {
      var sla = S.brSla || {};
      var sp = (S.brSp && S.brSp.dropoff_sp_info) || {};
      var recDel = (S.brRec && S.brRec.recipient && S.brRec.recipient.Delivered) || {};
      var meas = (S.brMeas && S.brMeas.list && S.brMeas.list[0] && S.brMeas.list[0].measure_infos) || [];
      var overSla = sla.over_sla_time > 0;
      var slaRecs = sla.sla_record_list || [];
      var dmgTag = trk.damaged_tag || {};
      var isDamaged = !!(dmgTag.tag || dmgTag.tag_text || dmgTag.is_damaged);
      var resched = S.brRec && S.brRec.reschedule_time;

      h += '<div class="xc">'
        + '<div class="xrw"><div class="xsec">SLA &amp; Prazos</div>'
        + '<span class="xg ' + (overSla ? 'ger' : 'gok') + '">' + (overSla ? 'Over SLA (' + sla.over_sla_time + ' ' + (sla.time_unit || 'd') + ')' : 'No Prazo') + '</span></div>'
        + '<div class="xstat xstat3">'
        + '<div class="xstat-i"><div class="xkl">Prazo SLA</div><div class="xkv" style="font-size:13.5px;">' + (sla.service_duration != null ? sla.service_duration + ' ' + (sla.time_unit || '') : '-') + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Duração Real</div><div class="xkv ' + (overSla ? 'cer' : '') + '" style="font-size:13.5px;">' + (sla.actual_service_duration != null ? sla.actual_service_duration + ' ' + (sla.time_unit || '') : '-') + '</div></div>'
        + '<div class="xstat-i"><div class="xkl">Limite</div><div class="xkv" style="font-size:13px;">' + (sla.expect_service_end_time ? fdd(sla.expect_service_end_time) : '-') + '</div></div>'
        + '</div>'
        + '<div class="xkv-row" style="margin-top:6px;"><span class="xkv-k">Início SLA</span><span class="xkv-v">' + (sla.service_start_time ? fdt(sla.service_start_time) : '-') + '</span></div>'
        + '<div class="xkv-row"><span class="xkv-k">Data Limite</span><span class="xkv-v">' + (sla.expect_service_end_time ? fdt(sla.expect_service_end_time) : '-') + '</span></div>'
        + (sla.estimate_delivery_time ? '<div class="xkv-row"><span class="xkv-k">Previsão Entrega (EDT)</span><span class="xkv-v">' + fdt(sla.estimate_delivery_time) + '</span></div>' : '')
        + '<div class="xkv-row"><span class="xkv-k">Canal / Pagamento</span><span class="xkv-v">' + esc(bi.channel_name || '-') + ' &bull; ' + esc(bi.payment_method || '-') + '</span></div>'
        + '</div>';

      if (slaRecs.length) {
        h += '<div class="xc"><div class="xsec" style="margin-bottom:6px;">Histórico SLA (' + slaRecs.length + ')</div>';
        slaRecs.forEach(function (sr, sidx) {
          var okSla = sr.service_achievement === 1;
          h += '<div style="padding:7px 0;' + (sidx > 0 ? 'border-top:1px solid #F0F0F0;' : '') + '">'
            + '<div class="xrw"><b style="font-size:12.5px;color:#222222;">' + esc(sr.sub_type || sr.business || 'SLA') + '</b>'
            + '<span class="xg ' + (okSla ? 'gok' : 'ger') + '">' + (okSla ? 'Cumprido' : 'Violado') + '</span></div>'
            + '<div class="xmt">Real: <b>' + (sr.actual_service_duration != null ? sr.actual_service_duration : '-') + ' ' + esc(sr.time_unit || '') + '</b> &bull; Fim: ' + (sr.actual_service_end_time ? fdt(sr.actual_service_end_time) : '-') + '</div></div>';
        });
        h += '</div>';
      }

      h += '<div class="xc"><div class="xsec" style="margin-bottom:6px;">Alertas &amp; Flags do Pacote</div>'
        + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">'
        + '<span class="xg ' + (isFlutuante ? 'ger' : 'gok') + '">' + (isFlutuante ? 'Missing Flutuante' : 'Sem Missing Flutuante') + '</span>'
        + '<span class="xg ' + (isDamaged ? 'ger' : 'gnt') + '">' + (isDamaged ? 'Avariado / Damaged' : 'Sem Avaria') + '</span>'
        + (S.brSp && S.brSp.is_self_collection ? '<span class="xg gpr">Self Collection (PUDO)</span>' : '')
        + (function () {
          if (!resched) return '';
          var rNum = Number(resched);
          var rTxt = (!isNaN(rNum) && rNum > 0) ? fdt(rNum > 1e11 ? rNum / 1000 : rNum) : (typeof resched === 'string' && resched.trim() && resched.trim() !== '-' && resched.trim() !== '/' && resched.trim() !== '0' ? resched.trim() : '');
          return (rTxt && rTxt.indexOf('NaN') < 0) ? '<span class="xg gwn">Reagendado: ' + esc(rTxt) + '</span>' : '';
        })()
        + '</div></div>';

      if (meas.length) {
        h += '<div class="xc"><div class="xsec" style="margin-bottom:6px;">Medições (DWS / ASM / Seller)</div>';
        meas.forEach(function (ms) {
          h += '<div class="xkv-row"><span class="xkv-k">' + esc(ms.scene_name) + '</span><span class="xkv-v">' + ms.length + 'x' + ms.width + 'x' + ms.height + ' cm &bull; ' + ms.weight + 'g</span></div>';
        });
        h += '</div>';
      }
      if (sp.point_name || recDel.driver_name) {
        h += '<div class="xc"><div class="xsec" style="margin-bottom:6px;">Ponto &amp; Entrega</div>'
          + (sp.point_name ? '<div class="xkv-row"><span class="xkv-k">Service Point</span><span class="xkv-v">' + esc(sp.point_name) + ' (' + esc(sp.address || '-') + ')</span></div>' : '')
          + (recDel.driver_name ? '<div class="xkv-row"><span class="xkv-k">Entregue por</span><span class="xkv-v">' + esc(recDel.driver_name) + ' &bull; ' + fdt(recDel.ctime) + '</span></div>' : '')
          + '</div>';
      }
    }
    return h;
  }

  function loadEahHistory(onDone) {
    api('/api/in-station/admin/common_site/eha/order/history/inbound?pageno=1&count=24').then(function (d) {
      S.eahHist = (d && d.list) || [];
      S.eahHistTotal = (d && d.total != null) ? d.total : S.eahHist.length;
      S.sync = nowS();
      if (S.mod === 'eah') draw({ silent: true });
    }).catch(function () {}).finally(function () { if (onDone) onDone(); });
  }

  function isEahWaitingTicket(eo) {
    if (!eo) return false;
    var rid = eo.reason && String(eo.reason.reason_id || '');
    return rid === 'ER20' || eo.fua_id === 14 || eo.follow_up_type === 8;
  }

  function isEahTicketAction(eo) {
    if (!eo || isEahWaitingTicket(eo)) return false;
    var fn = String(eo.follow_up_function || '').toLowerCase();
    return fn === 'submit ticket' || eo.follow_up_type === 5 || eo.follow_up_type === 6 || eo.fua_id === 11 || eo.fua_id === 12;
  }

  function clearEahTicketDraft() {
    (S.eahFiles || []).forEach(function (f) {
      if (f && f.preview && window.URL && URL.revokeObjectURL) {
        try { URL.revokeObjectURL(f.preview); } catch (_) {}
      }
    });
    S.eahComment = '';
    S.eahFiles = [];
    S.eahUploading = false;
    S.eahUploadCount = 0;
    S.eahUploadProg = '';
    S.eahReqComment = true;
    S.eahReqAttach = true;
  }

  function loadEahRespondInfo(ticketId) {
    if (!ticketId) return;
    api('/ticketcenter-api/escalation_ticket/ticket/respond_info?ticket_id=' + encodeURIComponent(ticketId)).then(function (d) {
      if (!d || !S.eahEo || S.eahEo.ticket_id !== ticketId) return;
      var mf = Array.isArray(d.mandatory_fields) ? d.mandatory_fields : [];
      S.eahReqComment = mf.length ? (mf.indexOf(1) >= 0) : true;
      S.eahReqAttach = d.attachments_required !== false && (!mf.length || mf.indexOf(2) >= 0);
      if (S.mod === 'eah' && S.eahStep === 'resolve') draw({ silent: true });
    }).catch(function () {});
  }

  function syncEahUploadState() {
    var active = 0;
    (S.eahFiles || []).forEach(function (f) {
      if (f && f.status === 'uploading') active++;
    });
    S.eahUploadCount = active;
    S.eahUploading = active > 0;
    S.eahUploadProg = active > 0 ? ('Enviando ' + active + (active === 1 ? ' foto...' : ' fotos...')) : '';
  }

  function uploadEahFiles(files) {
    if (!files || !files.length) return;
    var arr = Array.prototype.slice.call(files);
    var orig = window.location.origin;
    if (!orig || orig === 'null' || orig.indexOf('http') !== 0) {
      toast('Abra https://spx.shopee.com.br logado.');
      return;
    }
    S.er = '';
    var draftRef = S.eahFiles;
    arr.forEach(function (f, i) {
      var fname = f.name || ('foto_' + Date.now() + '_' + i + '.jpg');
      var uid = 'ef_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      var prev = '';
      try {
        if (f.type && f.type.indexOf('image/') === 0 && window.URL && URL.createObjectURL) {
          prev = URL.createObjectURL(f);
        }
      } catch (_) {}
      var entry = {
        uid: uid,
        file_name: fname,
        url: '',
        preview: prev,
        status: 'uploading',
        error: ''
      };
      draftRef.push(entry);

      var fd = new FormData();
      fd.append('file', f, fname);
      fetch(orig + '/ticketcenter-api/escalation_ticket/attachment/upload', {
        method: 'POST',
        credentials: 'include',
        headers: { 'accept': 'application/json, text/plain, */*' },
        body: fd
      }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (j) {
        if (!j || j.retcode !== 0 || !j.data || !j.data.url) {
          throw new Error((j && j.message) || ('Erro upload ' + (j && j.retcode)));
        }
        if (S.eahFiles !== draftRef || draftRef.indexOf(entry) < 0) return;
        entry.file_name = j.data.file_name || fname;
        entry.url = j.data.url;
        entry.status = 'done';
        entry.error = '';
        syncEahUploadState();
        if (S.mod === 'eah' && S.eahStep === 'resolve') draw({ silent: true });
      }).catch(function (e) {
        if (S.eahFiles !== draftRef || draftRef.indexOf(entry) < 0) return;
        entry.status = 'error';
        entry.error = e && e.message ? e.message : 'Falha no upload';
        toast('Erro ao subir ' + fname + ': ' + entry.error);
        syncEahUploadState();
        if (S.mod === 'eah' && S.eahStep === 'resolve') draw({ silent: true });
      });
    });
    syncEahUploadState();
    draw({ silent: true });
  }

  function scanEahBr(raw) {
    var clean = String(raw || '').toUpperCase().trim();
    if (!clean) return;
    S.eahIn = '';
    S.focusId = '';
    S.eahBr = clean;
    S.eahBasic = null;
    S.eahOrdInfo = null;
    S.eahPickTab = 'reason';
    S.eahReasonQ = '';
    S.eahSelRid = '';
    S.eahEo = null;
    clearEahTicketDraft();
    S.eahStep = 'loading';
    S.er = '';
    S.ld = true;
    draw();

    var q = encodeURIComponent(clean);
    Promise.all([
      api('/api/in-station/admin/common_site/eha/order_info?shipment_id=' + q).catch(function () { return null; }),
      api('/api/in-station/admin/common_site/eha/query_latest_eo?shipment_id=' + q).catch(function () { return null; })
    ]).then(function (res) {
      var ordInfo = res[0];
      var latestRes = res[1];
      S.eahOrdInfo = ordInfo || null;
      S.eahBasic = (ordInfo && ordInfo.order_basic_rsp) || null;
      S.sync = nowS();

      var eo = latestRes && latestRes.eo_info;
      var pendingList = (eo && eo.reason_list || []).filter(function (x) { return x.reason_status !== 2; });
      var isPendingEo = !!(eo && eo.eo_status !== 3 && eo.eo_status !== 6 && (pendingList.length > 0 || eo.ticket_id));

      if (isPendingEo) {
        var er = pendingList[0] || {
          reason_id: '',
          reason_desc: eo.banner_info || 'Tratativa pendente',
          local_lang: eo.banner_info || 'Tratativa pendente',
          follow_up_id: 0,
          follow_up_action: eo.ticket_id ? 'Aguardando Ticket' : 'Offline Resolve',
          follow_up_function: '',
          follow_up_type: 0,
          can_action_fua: !eo.ticket_id,
          can_cancel: !!eo.cancel_enable
        };
        S.eahEo = {
          isRealPending: true,
          eo_id: eo.eo_id,
          shipment_id: clean,
          reason: {
            reason_id: String(er.reason_id || ''),
            reason_desc: er.reason_desc || '',
            local_lang: er.local_lang || er.reason_desc || ''
          },
          pending_list: pendingList,
          follow_up_action: er.follow_up_action || er.follow_up_function || 'Offline Resolve',
          follow_up_function: er.follow_up_function || '',
          follow_up_type: er.follow_up_type || 0,
          fua_id: er.follow_up_id != null ? er.follow_up_id : 0,
          can_action_fua: er.can_action_fua !== false && !!er.reason_id,
          can_cancel: er.can_cancel !== false && eo.cancel_enable !== false && !!er.reason_id,
          restriction: er.fua_restriction_message || '',
          guide_line: er.guide_line || '',
          ticket_id: er.case_ticket_id || eo.ticket_id || '',
          status_str: eo.eo_status_str || 'Pending Resolved',
          status_tone: 'wn',
          created_time: eo.create_time || eo.eha_inbound_time || 0,
          last_req: null
        };
        if (isEahWaitingTicket(S.eahEo)) {
          S.eahEo.can_action_fua = false;
        } else if (isEahTicketAction(S.eahEo) && S.eahEo.ticket_id) {
          loadEahRespondInfo(S.eahEo.ticket_id);
        }
        S.eahStep = 'resolve';
        toast('Pendencia em aberto encontrada no SPX');
        return;
      }

      // Fallback pelo historico recente caso query_latest_eo nao retorne dados
      if (!eo && S.eahHist && S.eahHist.length) {
        var histMatch = null;
        for (var i = 0; i < S.eahHist.length; i++) {
          if (String(S.eahHist[i].shipment_id || '').toUpperCase() === clean) { histMatch = S.eahHist[i]; break; }
        }
        if (histMatch && (histMatch.exception_order_status === 5 || histMatch.exception_order_status === 1) && histMatch.reason) {
          var hr = histMatch.reason;
          var hrMatch = null;
          for (var j = 0; j < EAH_REASONS.length; j++) {
            if (String(EAH_REASONS[j].reason_id) === String(hr.reason_id)) { hrMatch = EAH_REASONS[j]; break; }
          }
          S.eahEo = {
            isRealPending: true,
            eo_id: histMatch.exception_order_id || '-',
            shipment_id: clean,
            reason: {
              reason_id: String(hr.reason_id || ''),
              reason_desc: hr.reason_desc || '',
              local_lang: hr.local_lang || hr.reason_desc || ''
            },
            pending_list: [],
            follow_up_action: (hrMatch && hrMatch.follow_up_action) || 'Offline Resolve',
            follow_up_function: (hrMatch && hrMatch.follow_up_function) || '',
            follow_up_type: (hrMatch && hrMatch.follow_up_id === 11) ? 5 : 0,
            fua_id: (hrMatch && hrMatch.follow_up_id != null) ? hrMatch.follow_up_id : 0,
            can_action_fua: true,
            can_cancel: true,
            restriction: '',
            guide_line: '',
            ticket_id: '',
            status_str: histMatch.exception_order_status_string || 'Pending Resolved',
            status_tone: 'wn',
            created_time: histMatch.operator_time || histMatch.ctime || 0,
            last_req: null
          };
          S.eahStep = 'resolve';
          toast('Pendencia em aberto encontrada no historico');
          return;
        }
      }

      S.eahStep = 'pick';
    }).finally(function () { S.ld = false; draw(); });
  }

  function pickEahReason(rid) {
    var r = null;
    for (var i = 0; i < EAH_REASONS.length; i++) {
      if (String(EAH_REASONS[i].reason_id) === String(rid)) { r = EAH_REASONS[i]; break; }
    }
    if (!r || !S.eahBr || S.eahBusy) return;
    var reqBody = { shipment_id: S.eahBr, reason_id: String(r.reason_id) };
    clearEahTicketDraft();
    S.eahBusy = true; S.er = ''; draw();
    api('/api/in-station/admin/common_site/eha/inbound', { method: 'POST', body: reqBody }).then(function (d) {
      var eo = (d && d.eo_info) || {};
      var er = (eo.reason_list && eo.reason_list[0]) || r;
      S.eahEo = {
        isRealPending: true,
        isRealDone: false,
        eo_id: eo.eo_id || '-',
        shipment_id: S.eahBr,
        reason: {
          reason_id: String(er.reason_id || r.reason_id),
          reason_desc: er.reason_desc || r.reason_desc,
          local_lang: er.local_lang || er.reason_desc || r.local_lang
        },
        pending_list: eo.reason_list || [],
        follow_up_action: er.follow_up_action || er.follow_up_function || r.follow_up_action || 'Offline Resolve',
        follow_up_function: er.follow_up_function || r.follow_up_function || '',
        follow_up_type: er.follow_up_type || (r.follow_up_id === 11 ? 5 : 0),
        fua_id: er.follow_up_id != null ? er.follow_up_id : (r.follow_up_id != null ? r.follow_up_id : 0),
        can_action_fua: er.can_action_fua !== false,
        can_cancel: er.can_cancel !== false && eo.cancel_enable !== false,
        restriction: er.fua_restriction_message || '',
        guide_line: er.guide_line || '',
        ticket_id: er.case_ticket_id || eo.ticket_id || '',
        status_str: eo.eo_status_str || 'Pending Resolved',
        status_tone: 'wn',
        created_time: eo.create_time || eo.eha_inbound_time || Math.floor(Date.now() / 1000),
        last_req: { method: 'POST', url: '/api/in-station/admin/common_site/eha/inbound', body: reqBody }
      };
      if (isEahTicketAction(S.eahEo) && S.eahEo.ticket_id) {
        loadEahRespondInfo(S.eahEo.ticket_id);
      }
      S.eahLog.unshift({
        ts: nowS(),
        br: S.eahBr,
        eo_id: S.eahEo.eo_id,
        reason: S.eahEo.reason.local_lang,
        op: 'Inbound',
        status: S.eahEo.status_str,
        tone: 'wn'
      });
      S.eahStep = 'resolve';
      S.sync = nowS();
      toast(isEahTicketAction(S.eahEo) ? 'Motivo registrado! Anexe as fotos e envie o ticket.' : 'Inbound EHA registrado!');
      loadEahHistory();
    }).catch(function (e) {
      S.er = e.message;
      toast('Erro EHA Inbound: ' + e.message);
    }).finally(function () { S.eahBusy = false; draw(); });
  }

  function actEah(action) {
    if (!S.eahEo || S.eahBusy) return;
    var eo = S.eahEo;
    var r = eo.reason;
    if (action === 'resolve') {
      var isTicket = isEahTicketAction(eo);
      var actLabel = isTicket ? 'Submit Ticket' : (eo.follow_up_action || 'Offline Resolve');
      var fuaId = eo.fua_id != null ? eo.fua_id : 0;
      var resBody;
      var cmt = String(S.eahComment || '').trim();
      var readyFiles = (S.eahFiles || []).filter(function (f) { return f && f.url && f.status !== 'uploading' && f.status !== 'error'; });
      if (isTicket) {
        if (S.eahUploadCount > 0) { toast('Aguarde o envio das fotos terminar (' + S.eahUploadCount + ').'); return; }
        if (S.eahReqComment && !cmt) { toast('Preencha o comentário obrigatório.'); return; }
        if (S.eahReqAttach && !readyFiles.length) { toast('Anexe pelo menos 1 foto ou arquivo.'); return; }
        resBody = {
          shipment_id: eo.shipment_id,
          reason_id: String(r.reason_id),
          is_pda_process: false,
          fua_id: fuaId,
          comment: cmt,
          attachment_list: readyFiles.map(function (f) { return { file_name: f.file_name, url: f.url }; })
        };
      } else {
        resBody = { shipment_id: eo.shipment_id, reason_id: String(r.reason_id), fua_id: fuaId };
      }
      var filesCount = readyFiles.length;
      S.eahBusy = true; S.er = ''; draw();
      api('/api/in-station/admin/common_site/eha/resolve_reason', { method: 'POST', body: resBody }).then(function (d) {
        var neo = (d && d.eo_info) || {};
        eo.eo_id = neo.eo_id || eo.eo_id;
        eo.ticket_id = neo.ticket_id || eo.ticket_id;
        eo.status_str = isTicket ? (neo.banner_info || 'Ticket Submitted') : (neo.eo_status_str || 'Resolved');
        eo.status_tone = 'ok';
        eo.isRealDone = true;
        if (isTicket) {
          eo.isTicketSubmitted = true;
          eo.submitted_comment = cmt;
          eo.submitted_files = filesCount;
          clearEahTicketDraft();
        }
        eo.last_req = { method: 'POST', url: '/api/in-station/admin/common_site/eha/resolve_reason', body: resBody };
        S.eahLog.unshift({
          ts: nowS(),
          br: eo.shipment_id,
          eo_id: eo.eo_id,
          reason: r.local_lang || r.reason_desc,
          op: actLabel + (isTicket && eo.ticket_id ? ' (' + eo.ticket_id + ')' : ''),
          status: eo.status_str,
          tone: 'ok'
        });
        S.eahStep = 'done';
        S.sync = nowS();
        toast(isTicket ? ('Ticket enviado! ' + (eo.ticket_id || '')) : (actLabel + ' concluído!'));
        loadEahHistory();
      }).catch(function (e) {
        S.er = e.message;
        toast('Erro ao resolver: ' + e.message);
      }).finally(function () { S.eahBusy = false; draw(); });
    } else if (action === 'cancel') {
      var canBody = { shipment_id: eo.shipment_id, reason_id: String(r.reason_id), reason_desc: r.reason_desc, local_lang: r.local_lang };
      S.eahBusy = true; S.er = ''; draw();
      api('/api/in-station/admin/common_site/eha/cancel_eo_reason', { method: 'POST', body: canBody }).then(function (d) {
        var neo = (d && d.eo_info) || {};
        eo.eo_id = neo.eo_id || eo.eo_id;
        eo.status_str = neo.eo_status_str || 'Cancelled';
        eo.status_tone = 'er';
        eo.isRealDone = true;
        clearEahTicketDraft();
        eo.last_req = { method: 'POST', url: '/api/in-station/admin/common_site/eha/cancel_eo_reason', body: canBody };
        S.eahLog.unshift({
          ts: nowS(),
          br: eo.shipment_id,
          eo_id: eo.eo_id,
          reason: r.local_lang || r.reason_desc,
          op: 'Cancel ER',
          status: eo.status_str,
          tone: 'er'
        });
        S.eahStep = 'done';
        S.sync = nowS();
        toast('Cancel ER concluído!');
        loadEahHistory();
      }).catch(function (e) {
        S.er = e.message;
        toast('Erro ao cancelar ER: ' + e.message);
      }).finally(function () { S.eahBusy = false; draw(); });
    }
  }

  function resetEahFlow() {
    S.eahStep = 'scan';
    S.eahBr = '';
    S.eahBasic = null;
    S.eahOrdInfo = null;
    S.eahPickTab = 'reason';
    S.eahReasonQ = '';
    S.eahSelRid = '';
    S.eahEo = null;
    clearEahTicketDraft();
    S.eahIn = '';
    S.focusId = '';
    S.er = '';
    draw();
  }

  function renderEah() {
    var h = '';

    // 1. Barra de Bipagem (Bipar ou Inserir SPX TN)
    h += '<div class="xc" style="padding:10px;">'
      + '<div class="xin-row" style="margin:0;">'
      + '<div style="position:relative;flex:1;display:flex;align-items:center;">'
      + '<span style="position:absolute;left:10px;color:#8C8C8C;display:flex;align-items:center;pointer-events:none;">' + svgScan + '</span>'
      + '<input class="xin" id="sxeahbr" placeholder="Bipar ou Inserir SPX TN" value="' + esc(S.eahIn) + '" style="margin:0;flex:1;padding-left:32px;padding-right:32px;">'
      + '<button id="sxeahclear" type="button" aria-label="Limpar" style="position:absolute;right:8px;border:0;background:#EBEBEB;color:#555555;width:22px;height:22px;border-radius:99px;font-size:12px;font-weight:700;cursor:pointer;display:' + (S.eahIn ? 'flex' : 'none') + ';align-items:center;justify-content:center;padding:0;line-height:1;">&#10005;</button>'
      + '</div>'
      + '<button class="xb" id="sxeahcam" aria-label="Scanner">' + svgCam + '</button>'
      + '<button class="xb xbo" id="sxeahgo">Bipar</button>'
      + '</div></div>';

    // 2. Area dinamica conforme S.eahStep
    if (S.ld || S.eahBusy || S.eahStep === 'loading') {
      h += '<div class="xc" style="text-align:center;padding:24px;color:#8C8C8C;font-size:13px;">' + (S.eahBusy ? 'Enviando requisição ao SPX...' : 'Consultando pendências e dados do pacote...') + '</div>';
    } else if (S.eahStep === 'scan') {
      h += '<div class="xc" style="text-align:center;padding:28px 16px;">'
        + '<div style="font-size:14px;font-weight:700;color:#222222;margin-bottom:4px;">To Resolve</div>'
        + '<div style="font-size:13px;color:#8C8C8C;">Bipe ou insira o SPX TN (BR) acima para iniciar a tratativa.</div>'
        + '</div>';
    } else if (S.eahStep === 'pick') {
      var bs = S.eahBasic || {};
      var bsStatus = bs.order_status || '';
      var bsTone = bsStatus ? stTone(bsStatus) : 'nt';
      var oi = S.eahOrdInfo || {};
      var ohRsp = oi.on_hold_record_rsp || oi.on_hold_records || {};
      var fwdRecs = ohRsp.forward_list || ohRsp.forward_records || ohRsp.list || [];
      var valAtt = ohRsp.valid_delivery_attempts != null ? ohRsp.valid_delivery_attempts : (oi.valid_delivery_attempts != null ? oi.valid_delivery_attempts : 0);
      var remAtt = ohRsp.remaining_delivery_attempts != null ? ohRsp.remaining_delivery_attempts : (oi.remaining_delivery_attempts != null ? oi.remaining_delivery_attempts : 3);

      h += '<div class="xc" style="padding:12px;">'
        + '<div class="xrw" style="margin-bottom:10px;align-items:flex-start;">'
        + '<div style="min-width:0;flex:1;">'
        + '<div class="xsec">Adicionar Motivo de Tratativa</div>'
        + '<div style="margin-top:5px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">'
        + '<span class="xbr-id" data-cp="' + esc(S.eahBr) + '" title="Toque para copiar BR">' + esc(S.eahBr) + ' ' + svgCopy + '</span>'
        + (bsStatus ? '<span class="xg g' + bsTone + '">' + esc(bsStatus) + '</span>' : '')
        + '</div>'
        + '</div>'
        + '<button class="xb" id="sxeahreset" aria-label="Fechar" style="padding:6px 8px;min-height:32px;flex-shrink:0;">' + svgCls + '</button>'
        + '</div>';

      // 3 Abas oficiais do PDA (Selecione o motivo | Informacoes basicas | Registros em espera)
      h += '<div class="xsg" style="margin-bottom:10px;">'
        + '<div class="xsgb ' + (S.eahPickTab === 'reason' ? 'on' : '') + '" data-eah-pt="reason">Selecione o motivo</div>'
        + '<div class="xsgb ' + (S.eahPickTab === 'basic' ? 'on' : '') + '" data-eah-pt="basic">Info básicas</div>'
        + '<div class="xsgb ' + (S.eahPickTab === 'hold' ? 'on' : '') + '" data-eah-pt="hold">Em espera (' + fwdRecs.length + ')</div>'
        + '</div>';

      if (S.eahPickTab === 'reason') {
        var rq = String(S.eahReasonQ || '').trim().toLowerCase();
        var rList = EAH_REASONS.filter(function (r) {
          if (!rq) return true;
          return (String(r.reason_id) + ' ' + String(r.local_lang || r.reason_desc)).toLowerCase().indexOf(rq) >= 0;
        });
        h += '<input class="xin" id="sxeahreq" placeholder="Buscar motivo de EHA (ex: 53, 55, 116, 26, 113)..." value="' + esc(S.eahReasonQ) + '" style="margin-bottom:8px;">';
        h += '<div style="margin-bottom:10px;">';
        if (!rList.length) {
          h += '<div class="xmt" style="text-align:center;padding:14px 0;">Nenhum motivo encontrado.</div>';
        } else {
          rList.forEach(function (r) {
            var isSel = String(S.eahSelRid) === String(r.reason_id);
            h += '<div class="xrad-row ' + (isSel ? 'on' : '') + '" data-eah-sel="' + esc(r.reason_id) + '">'
              + '<div style="flex:1;min-width:0;font-size:13.5px;color:#222222;line-height:1.35;">'
              + '<b style="color:#EE4D2D;margin-right:5px;">' + esc(r.reason_id) + '</b>'
              + '<span>' + esc(r.local_lang || r.reason_desc) + '</span>'
              + '</div>'
              + '<div class="xrad"></div>'
              + '</div>';
          });
        }
        h += '</div>';
      } else if (S.eahPickTab === 'basic') {
        h += '<div style="margin-bottom:10px;">'
          + '<div class="xkv-row"><span class="xkv-k">Status do Pedido</span><span class="xkv-v">' + esc(bs.order_status || '-') + '</span></div>'
          + '<div class="xkv-row"><span class="xkv-k">Destino</span><span class="xkv-v">' + esc(bs.destination_station || '-') + '</span></div>'
          + '<div class="xkv-row"><span class="xkv-k">Destino de retorno</span><span class="xkv-v">' + esc(bs.return_destination_station || '-') + '</span></div>'
          + '<div class="xkv-row"><span class="xkv-k">Conta do Pedido</span><span class="xkv-v">' + esc(bs.order_account || bs.account_type || 'Marketplace') + '</span></div>'
          + '<div class="xkv-row"><span class="xkv-k">Tipo de Fonte</span><span class="xkv-v">' + esc(bs.source_type || 'MP') + '</span></div>'
          + '<div class="xkv-row"><span class="xkv-k">Método de Pagamento</span><span class="xkv-v">' + esc(bs.payment_method || '-') + '</span></div>'
          + '<div class="xkv-row"><span class="xkv-k">Categoria de loja</span><span class="xkv-v">' + esc(bs.shop_category || '-') + '</span></div>'
          + '<div class="xkv-row"><span class="xkv-k">Fluxo</span><span class="xkv-v">' + (bs.forward === false ? 'Return' : 'Forward') + '</span></div>'
          + '</div>';
      } else {
        h += '<div style="margin-bottom:10px;">'
          + '<div class="xkv-row"><span class="xkv-k">Tentativas de entrega válidas</span><span class="xkv-v">' + esc(valAtt) + '</span></div>'
          + '<div class="xkv-row"><span class="xkv-k">Tentativas de entrega restantes</span><span class="xkv-v">' + esc(remAtt) + '</span></div>';
        if (!fwdRecs.length) {
          h += '<div style="text-align:center;padding:18px 8px;color:#8C8C8C;font-size:13px;">Nenhum registro em espera.</div>';
        } else {
          fwdRecs.forEach(function (rec) {
            h += '<div style="padding:9px 10px;margin-top:8px;background:#F7F7F7;border:1px solid #EBEBEB;border-radius:4px;">'
              + '<div class="xrw"><b style="font-size:12.5px;color:#222222;">' + esc(rec.on_hold_reason || rec.reason || 'On-hold') + '</b>'
              + '<span class="xmt" style="margin:0;">' + (rec.ctime ? fdt(rec.ctime) : '') + '</span></div>'
              + (rec.driver_name ? '<div class="xmt">Driver: <b>' + esc(rec.driver_name) + '</b></div>' : '')
              + '</div>';
          });
        }
        h += '</div>';
      }

      h += '<button class="xb xbo" id="sxeahconf" ' + (!S.eahSelRid ? 'disabled style="width:100' + P + ';min-height:42px;opacity:.45;cursor:not-allowed;font-size:14px;"' : 'style="width:100' + P + ';min-height:42px;font-size:14px;"') + '>Confirmar</button>'
        + '</div>';
    } else if (S.eahStep === 'resolve' && S.eahEo) {
      var eo = S.eahEo;
      var eoPkgSt = (S.eahBasic && S.eahBasic.order_status) || '';
      var eoPkgTn = eoPkgSt ? stTone(eoPkgSt) : 'nt';
      var isTktAct = isEahTicketAction(eo);
      var isWaitTkt = isEahWaitingTicket(eo);
      var actLbl = isTktAct ? 'Submit Ticket' : (eo.follow_up_action || 'Offline Resolve');
      h += '<div class="xc">'
        + '<div class="xrw" style="margin-bottom:8px;">'
        + '<span class="xbr-id" data-cp="' + esc(eo.shipment_id) + '" title="Toque para copiar BR">' + esc(eo.shipment_id) + ' ' + svgCopy + '</span>'
        + '<span class="xg gwn">' + esc(eo.status_str) + '</span>'
        + '</div>'
        + (eoPkgSt ? '<div class="xkv-row"><span class="xkv-k">Status do Pacote</span><span class="xkv-v"><span class="xg g' + eoPkgTn + '">' + esc(eoPkgSt) + '</span></span></div>' : '')
        + '<div class="xkv-row"><span class="xkv-k">Exception Order ID</span><span class="xkv-v">' + esc(eo.eo_id) + '</span></div>'
        + (eo.ticket_id ? '<div class="xkv-row"><span class="xkv-k">Ticket ID</span><span class="xkv-v"><span class="xbr-id" data-cp="' + esc(eo.ticket_id) + '" style="font-size:12px;">' + esc(eo.ticket_id) + ' ' + svgCopy + '</span></span></div>' : '')
        + '<div class="xkv-row"><span class="xkv-k">Mapeando Tipo de TN</span><span class="xkv-v">SPX TN</span></div>'
        + (eo.created_time ? '<div class="xkv-row"><span class="xkv-k">Criado em</span><span class="xkv-v">' + fdt(eo.created_time) + '</span></div>' : '')
        + '</div>';

      h += '<div class="xc">'
        + '<div class="xsec" style="margin-bottom:8px;">' + (isTktAct ? 'Enviar Ticket (Escalate to HQ)' : 'Lista de Motivos de Tratativa') + '</div>'
        + '<div class="xrw" style="padding:7px 0;border-bottom:1px solid #F0F0F0;">'
        + '<div style="font-size:13px;color:#222222;min-width:0;">Motivo: <b>' + esc(eo.reason.local_lang || eo.reason.reason_desc) + '</b>' + (eo.reason.reason_id ? ' (ID ' + esc(eo.reason.reason_id) + ')' : '') + '</div>'
        + '<span style="color:#D46B08;font-weight:600;font-size:12px;flex-shrink:0;">Pendente</span>'
        + '</div>'
        + '<div class="xkv-row"><span class="xkv-k">Ação em sequência</span><span class="xkv-v" style="color:#EE4D2D;">' + esc(eo.follow_up_action || actLbl) + '</span></div>'
        + (eo.guide_line ? '<div class="xkv-row"><span class="xkv-k">Guideline</span><span class="xkv-v">' + esc(eo.guide_line) + '</span></div>' : '')
        + (eo.restriction ? '<div class="xmt" style="color:#CF1322;font-weight:600;margin-top:8px;">Restrição: ' + esc(eo.restriction) + '</div>' : '')
        + (eo.pending_list && eo.pending_list.length > 1 ? '<div class="xmt" style="color:#D46B08;font-weight:600;margin-top:6px;">+ ' + (eo.pending_list.length - 1) + ' outro(s) motivo(s) pendente(s) neste EO.</div>' : '');

      if (isTktAct && eo.can_action_fua !== false) {
        var readyCount = (S.eahFiles || []).filter(function (f) { return f && f.url && f.status !== 'uploading' && f.status !== 'error'; }).length;
        var canSub = S.eahUploadCount === 0 && (!S.eahReqComment || String(S.eahComment || '').trim().length > 0) && (!S.eahReqAttach || readyCount > 0);
        h += '<div style="margin-top:12px;padding-top:10px;border-top:1px solid #EAECEF;">'
          + '<label for="sxeahcmt" style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:5px;">' + (S.eahReqComment ? '<span style="color:#D92D20;">*</span> ' : '') + 'Comentário (Remark)</label>'
          + '<textarea class="xin" id="sxeahcmt" rows="3" placeholder="Descreva a avaria (ex: LIQUIDO, embalagem rasgada, produto quebrado)..." style="margin:0 0 10px;width:100' + P + ';min-height:74px;font-size:16px;line-height:1.35;resize:vertical;font-family:inherit;">' + esc(S.eahComment || '') + '</textarea>'
          + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">'
          + '<span style="font-size:12px;font-weight:600;color:#374151;">' + (S.eahReqAttach ? '<span style="color:#D92D20;">*</span> ' : '') + 'Fotos / Anexos (' + readyCount + (S.eahUploadCount > 0 ? (' + ' + S.eahUploadCount + ' enviando') : '') + ')</span>'
          + (S.eahUploadCount > 0 ? '<span style="font-size:11.5px;font-weight:600;color:#E03E23;">' + esc(S.eahUploadProg || 'Enviando...') + '</span>' : '')
          + '</div>'
          + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">'
          + '<button type="button" class="xb" id="sxeahbcam" style="min-height:40px;font-size:12.5px;">' + svgCam + ' Tirar Foto</button>'
          + '<button type="button" class="xb" id="sxeahbgal" style="min-height:40px;font-size:12.5px;">Galeria / Arquivos</button>'
          + '</div>'
          + '<input type="file" id="sxeahfcam" accept="image/*" capture="environment" style="display:none;">'
          + '<input type="file" id="sxeahfgal" accept=".csv,.txt,.pdf,.xls,.xlsx,.zip,.html,.jpeg,.png,.jpg,image/*" multiple style="display:none;">';

        if (S.eahFiles.length) {
          h += '<div style="display:flex;flex-direction:column;gap:6px;margin-bottom:4px;">';
          S.eahFiles.forEach(function (f, fi) {
            var fSt = f.status || 'done';
            var stLbl = fSt === 'uploading'
              ? '<span style="font-size:10.5px;font-weight:600;color:#B45309;">Enviando...</span>'
              : (fSt === 'error'
                ? '<span style="font-size:10.5px;font-weight:600;color:#B91C1C;">Erro: ' + esc(f.error || 'falha') + '</span>'
                : '<span style="font-size:10.5px;font-weight:600;color:#047857;">Pronto</span>');
            var rowBd = fSt === 'error' ? '#FECACA' : (fSt === 'uploading' ? '#FDE68A' : '#E5E7EB');
            var rowBg = fSt === 'error' ? '#FEF2F2' : (fSt === 'uploading' ? '#FFFBEB' : '#F9FAFB');
            h += '<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;background:' + rowBg + ';border:1px solid ' + rowBd + ';border-radius:6px;">'
              + (f.preview ? '<img src="' + esc(f.preview) + '" alt="" style="width:42px;height:42px;object-fit:cover;border-radius:4px;border:1px solid #E5E7EB;flex-shrink:0;' + (fSt === 'uploading' ? 'opacity:.7;' : '') + '">' : '<div style="width:42px;height:42px;border-radius:4px;background:#EAECEF;color:#6B7280;font-size:10px;font-weight:600;display:flex;align-items:center;justify-content:center;flex-shrink:0;">ARQ</div>')
              + '<div style="flex:1;min-width:0;">'
              + '<div style="font-size:12px;color:#111827;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(f.file_name) + '</div>'
              + '<div>' + stLbl + '</div>'
              + '</div>'
              + '<button type="button" data-eah-rmf="' + fi + '" aria-label="Remover anexo" style="border:1px solid #E5E7EB;background:#FFFFFF;color:#6B7280;width:28px;height:28px;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer;flex-shrink:0;">&#10005;</button>'
              + '</div>';
          });
          h += '</div>';
        } else {
          h += '<div style="font-size:11.5px;color:#6B7280;padding:8px 10px;background:#F9FAFB;border:1px dashed #D1D5DB;border-radius:6px;text-align:center;">Tire uma foto ou selecione da galeria (jpg, png, pdf...)</div>';
        }
        h += '</div>';

        h += '<div style="display:flex;flex-direction:column;gap:8px;margin-top:12px;">'
          + '<button class="xb xbo" id="sxeahsub" data-eah-act="resolve" style="width:100' + P + ';min-height:42px;font-size:14px;' + (!canSub ? 'opacity:.48;' : '') + '">Submit Ticket</button>'
          + (eo.can_cancel !== false ? '<button class="xb" data-eah-act="cancel" style="width:100' + P + ';min-height:40px;background:#FFF2F0;border-color:#FFCCC7;color:#CF1322;font-size:13px;font-weight:600;">Cancel ER</button>' : '')
          + '<button class="xb" id="sxeahreset" style="width:100' + P + ';min-height:40px;">Trocar BR</button>'
          + '</div></div>';
      } else {
        h += (isWaitTkt ? '<div style="margin-top:10px;padding:9px 10px;background:#F2FBF6;border:1px solid #BBF7D0;border-radius:6px;font-size:12.5px;color:#0F7B45;font-weight:500;">Ticket já enviado. Aguardando resolução do HQ.</div>' : '')
          + '<div style="display:flex;flex-direction:column;gap:8px;margin-top:12px;">'
          + (eo.can_action_fua !== false ? '<button class="xb xbo" data-eah-act="resolve" style="width:100' + P + ';min-height:42px;font-size:14px;">' + esc(actLbl) + '</button>' : '')
          + (eo.can_cancel !== false ? '<button class="xb" data-eah-act="cancel" style="width:100' + P + ';min-height:40px;background:#FFF2F0;border-color:#FFCCC7;color:#CF1322;font-size:13px;font-weight:600;">Cancel ER</button>' : '')
          + '<button class="xb" id="sxeahreset" style="width:100' + P + ';min-height:40px;">Trocar BR</button>'
          + '</div></div>';
      }
    } else if (S.eahStep === 'done' && S.eahEo) {
      var eod = S.eahEo;
      h += '<div class="xc">'
        + '<div class="xrw" style="margin-bottom:8px;">'
        + '<span class="xbr-id" data-cp="' + esc(eod.shipment_id) + '" title="Toque para copiar BR">' + esc(eod.shipment_id) + ' ' + svgCopy + '</span>'
        + '<span class="xg g' + eod.status_tone + '">' + esc(eod.status_str) + '</span>'
        + '</div>'
        + '<div class="xkv-row"><span class="xkv-k">Exception Order ID</span><span class="xkv-v">' + esc(eod.eo_id) + '</span></div>'
        + (eod.ticket_id ? '<div class="xkv-row"><span class="xkv-k">Ticket ID</span><span class="xkv-v"><span class="xbr-id" data-cp="' + esc(eod.ticket_id) + '" style="font-size:12px;">' + esc(eod.ticket_id) + ' ' + svgCopy + '</span></span></div>' : '')
        + '<div class="xkv-row"><span class="xkv-k">Mapeando Tipo de TN</span><span class="xkv-v">SPX TN</span></div>'
        + '</div>';

      h += '<div class="xc">'
        + '<div class="xsec" style="margin-bottom:8px;">Lista de Motivos de Tratativa</div>'
        + '<div class="xrw" style="padding:7px 0;border-bottom:1px solid #F0F0F0;">'
        + '<div style="font-size:13px;color:#222222;min-width:0;">Motivo: <b>' + esc(eod.reason.local_lang || eod.reason.reason_desc) + '</b> (ID ' + esc(eod.reason.reason_id) + ')</div>'
        + '<span style="color:#00A854;font-weight:600;display:inline-flex;align-items:center;gap:4px;font-size:12px;flex-shrink:0;">' + svgChk + ' ' + (eod.isTicketSubmitted ? 'Ticket Enviado' : 'Concluído') + '</span>'
        + '</div>'
        + '<div class="xkv-row"><span class="xkv-k">Status Final</span><span class="xkv-v">' + esc(eod.status_str) + '</span></div>'
        + (eod.isTicketSubmitted ? '<div class="xkv-row"><span class="xkv-k">Próximo passo</span><span class="xkv-v">Aguardando resolução do HQ</span></div>' : '')
        + (eod.submitted_comment ? '<div class="xkv-row"><span class="xkv-k">Comentário</span><span class="xkv-v">' + esc(eod.submitted_comment) + '</span></div>' : '')
        + (eod.submitted_files ? '<div class="xkv-row"><span class="xkv-k">Anexos</span><span class="xkv-v">' + eod.submitted_files + (eod.submitted_files === 1 ? ' arquivo' : ' arquivos') + '</span></div>' : '')
        + '<div style="display:flex;gap:8px;margin-top:12px;">'
        + '<button class="xb" data-br="' + esc(eod.shipment_id) + '" style="width:100' + P + ';min-height:40px;">Fluxograma</button>'
        + '</div></div>';
    }

    // 3. Secao inferior - Historico
    h += '<div class="xsg" style="margin-top:4px;">'
      + '<div class="xsgb ' + (S.eahTab === 'sim' ? 'on' : '') + '" data-eaht="sim">Sessão (' + S.eahLog.length + ')</div>'
      + '<div class="xsgb ' + (S.eahTab === 'spx' ? 'on' : '') + '" data-eaht="spx">Histórico SPX (' + (S.eahHistTotal || S.eahHist.length) + ')</div>'
      + '</div>';

    if (S.eahTab === 'sim') {
      if (S.eahLog.length) {
        h += '<button class="xb" id="sxeahclrlog" style="width:100' + P + ';margin-bottom:8px;">Limpar histórico da sessão</button>';
        h += '<div class="xlist">';
        S.eahLog.forEach(function (it) {
          h += '<div class="xrow" style="cursor:default;display:block;">'
            + '<div class="xrw">'
            + '<span class="xbr-id" data-cp="' + esc(it.br) + '" title="Toque para copiar BR">' + esc(it.br) + ' ' + svgCopy + '</span>'
            + '<div style="display:flex;gap:8px;align-items:center;"><span class="xg g' + it.tone + '">' + esc(it.status) + '</span>'
            + '<button class="xlink" data-br="' + esc(it.br) + '">Fluxograma</button></div>'
            + '</div>'
            + '<div class="xmt"><b>' + esc(it.op) + '</b> &bull; ' + esc(it.ts) + '</div>'
            + '<div class="xmt">Motivo: ' + esc(it.reason) + ' (' + esc(it.eo_id) + ')</div>'
            + '</div>';
        });
        h += '</div>';
      } else {
        h += '<div class="xc" style="text-align:center;color:#8C8C8C;padding:18px 12px;">Nenhuma ação realizada nesta sessão.</div>';
      }
    } else {
      if (!S.eahHist.length) {
        h += '<div class="xc" style="text-align:center;color:#8C8C8C;padding:18px 12px;">Nenhum histórico recente carregado do SPX.</div>';
      } else {
        h += '<div class="xlist">';
        S.eahHist.forEach(function (it) {
          var stStr = String(it.exception_order_status_string || '');
          var stLow = stStr.toLowerCase();
          var tn = stLow.indexOf('resolv') >= 0 ? 'ok' : (stLow.indexOf('cancel') >= 0 ? 'er' : 'wn');
          var rDesc = (it.reason && (it.reason.local_lang || it.reason.reason_desc)) || '-';
          h += '<div class="xrow" style="cursor:default;display:block;">'
            + '<div class="xrw">'
            + '<span class="xbr-id" data-cp="' + esc(it.shipment_id) + '" title="Toque para copiar BR">' + esc(it.shipment_id) + ' ' + svgCopy + '</span>'
            + '<div style="display:flex;gap:8px;align-items:center;"><span class="xg g' + tn + '">' + esc(stStr || '-') + '</span>'
            + '<button class="xlink" data-br="' + esc(it.shipment_id) + '">Fluxograma</button></div>'
            + '</div>'
            + '<div class="xmt">EO: <b>' + esc(it.exception_order_id || '-') + '</b> &bull; ' + fdt(it.operator_time || it.ctime) + '</div>'
            + '<div class="xmt"><b>' + esc(it.operation_string || '-') + ':</b> ' + esc(rDesc) + '</div>'
            + '<div class="xmt">Op: ' + esc(it.operator || '-') + '</div>'
            + '</div>';
        });
        h += '</div>';
      }
    }
    return h;
  }

  function draw(opts) {
    var isNav = !!(opts && opts.nav);
    var isHome = S.mod === 'home';
    var ttl = 'SPX Mobile', subHtml = esc((S.sync ? ('Atualizado ' + S.sync) : S.stationName) + ' • v6.24');
    if (S.mod === 'audit') {
      ttl = 'Audit Management';
      if (S.av === 'r' && S.t) {
        ttl = S.t.validation_task_id;
        subHtml = '<span class="xlive-dot"></span><span>' + esc(S.t._p + ' Window | ' + fdt(S.t.create_time)) + ' &bull; <span class="xs-sync">' + esc(S.sync || 'sincronizando...') + '</span></span>';
      } else if (S.av === 'd' && S.r) {
        ttl = S.r.target_id + (S.r.binding_entity ? ' (' + S.r.binding_entity + ')' : '');
        subHtml = '<span class="xlive-dot"></span><span>' + esc((S.t ? S.t.validation_task_id : 'Audit') + ' • ') + '<span class="xs-sync">' + esc(S.sync || 'sincronizando...') + '</span></span>';
      } else {
        subHtml = '<span class="xlive-dot"></span><span>Tempo real &bull; <span class="xs-sync">' + esc(S.sync || 'sincronizando...') + '</span></span>';
      }
    } else if (S.mod === 'order') {
      ttl = S.brId ? S.brId : 'Order Tracking';
      subHtml = esc('Pesquisa de Pacotes • v6.24');
    } else if (S.mod === 'eah') {
      ttl = 'Entrada e Resolução Única EHA';
      subHtml = esc('Single Inbound & Resolve • v6.24');
    } else if (S.mod === 'parcel') {
      ttl = 'Parcel Sweeper';
      subHtml = S.psView === 'detail' && S.psTask
        ? esc(S.psTask.task_id + (S.sync ? (' • ' + S.sync) : ''))
        : esc('Separação & Bipagem • v6.24');
    }

    var h = '';
    if (S.er) h += '<div class="xc" style="background:#FEF2F2;border-color:#FECACA;color:#DC2626;font-size:13px;font-weight:600;">Erro: ' + esc(S.er) + '</div>';
    if (S.ld && S.mod !== 'eah' && S.mod !== 'parcel') h += '<div class="xc" style="text-align:center;padding:28px;color:#8C8C8C;">Carregando dados do SPX...</div>';
    else if (isHome) h += renderHome();
    else if (S.mod === 'audit') h += renderAudit();
    else if (S.mod === 'eah') h += renderEah();
    else if (S.mod === 'parcel') h += renderParcel();
    else h += renderOrder();

    if (isHome) {
      hd.style.display = 'none';
      hd.innerHTML = '';
      topBg.style.display = 'block';
      bd.className = 'xbd xbd-home';
    } else {
      hd.style.display = 'flex';
      topBg.style.display = 'none';
      bd.className = 'xbd';
      hd.innerHTML = '<div class="xhl"><button class="xb" id="sxbk" aria-label="Voltar" style="padding:6px 8px;">' + svgBack + '</button>'
        + '<div style="min-width:0;"><div class="xt">' + esc(ttl) + '</div><div class="xs">' + subHtml + '</div></div></div>'
        + '<div class="xa"><button class="xb" id="sxhomebtn" aria-label="Início">' + svgHome + '</button><button class="xb" id="sxrf" aria-label="Atualizar">' + svgRef + '</button>' + (isNativeIosApp() ? '' : '<button class="xb" id="sxcl" aria-label="Fechar">' + svgCls + '</button>') + '</div>';
    }

    var prevScroll = bd.scrollTop;
    bd.innerHTML = h;
    if (isNav) {
      bd.scrollTop = (opts && opts.keepScroll != null) ? opts.keepScroll : 0;
      bd.classList.remove('xanim-in');
      void bd.offsetWidth;
      bd.classList.add('xanim-in');
    } else {
      bd.scrollTop = prevScroll;
    }

    bindEvents();
  }

  function showPrintModal(atId, url) {
    var old = document.getElementById('spx-print-modal');
    if (old) old.remove();
    var zoom = window.innerWidth < 600 ? 1.6 : 1.0;
    var m = document.createElement('div');
    m.id = 'spx-print-modal';
    m.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:6px;';
    m.innerHTML = '<div style="width:100%;max-width:960px;height:94vh;background:#FFFFFF;border-radius:8px;border:1px solid #E5E7EB;box-shadow:0 8px 28px rgba(0,0,0,.22);display:flex;flex-direction:column;overflow:hidden;">'
      + '<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-bottom:1px solid #E5E7EB;gap:8px;background:#FFFFFF;flex-shrink:0;">'
      + '<div class="xsec" style="font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Print AT ' + esc(atId) + '</div>'
      + '<div style="display:flex;gap:6px;align-items:center;flex-shrink:0;">'
      + '<button id="spx-pm-zout" aria-label="Diminuir zoom" style="border:1px solid #DCDFE6;background:#FFFFFF;color:#111827;border-radius:4px;padding:5px 9px;font-size:13px;font-weight:600;cursor:pointer;line-height:1;">&minus;</button>'
      + '<span id="spx-pm-zlbl" style="font-size:11.5px;font-weight:600;color:#374151;min-width:36px;text-align:center;font-variant-numeric:tabular-nums;">' + Math.round(zoom * 100) + '%</span>'
      + '<button id="spx-pm-zin" aria-label="Aumentar zoom" style="border:1px solid #DCDFE6;background:#FFFFFF;color:#111827;border-radius:4px;padding:5px 9px;font-size:13px;font-weight:600;cursor:pointer;line-height:1;">+</button>'
      + '<button id="spx-pm-ext" style="border:1px solid #DCDFE6;background:#FFFFFF;color:#222222;border-radius:4px;padding:6px 9px;font-size:12px;font-weight:600;cursor:pointer;">Abrir</button>'
      + '<button id="spx-pm-cls" style="border:0;background:#EE4D2D;color:#FFFFFF;border-radius:4px;padding:6px 11px;font-size:12px;font-weight:600;cursor:pointer;">Fechar</button>'
      + '</div></div>'
      + '<div id="spx-pm-wrap" style="flex:1;overflow:auto;-webkit-overflow-scrolling:touch;background:#F3F4F6;">'
      + '<iframe id="spx-pm-if" src="' + esc(url) + '" style="width:' + Math.round(100 / zoom) + '%;height:' + Math.round(100 / zoom) + '%;border:0;background:#FFFFFF;transform:scale(' + zoom + ');transform-origin:0 0;"></iframe>'
      + '</div></div>';
    document.body.appendChild(m);
    var ifr = document.getElementById('spx-pm-if');
    var zlbl = document.getElementById('spx-pm-zlbl');
    function applyZoom(nz) {
      zoom = Math.max(0.8, Math.min(3.0, Math.round(nz * 10) / 10));
      ifr.style.transform = 'scale(' + zoom + ')';
      ifr.style.width = Math.round(100 / zoom) + '%';
      ifr.style.height = Math.round(100 / zoom) + '%';
      zlbl.textContent = Math.round(zoom * 100) + '%';
    }
    m.onclick = function (ev) { if (ev.target === m) m.remove(); };
    document.getElementById('spx-pm-cls').onclick = function () { m.remove(); };
    document.getElementById('spx-pm-ext').onclick = function () { window.open(url, '_blank'); };
    document.getElementById('spx-pm-zout').onclick = function () { applyZoom(zoom - 0.2); };
    document.getElementById('spx-pm-zin').onclick = function () { applyZoom(zoom + 0.2); };
  }

  function bindEvents() {
    root.querySelectorAll('#sxcl').forEach(function (cl) {
      cl.onclick = function () {
        if (window.__sxTm) { clearInterval(window.__sxTm); window.__sxTm = null; }
        if (window.__sxVisCleanup) { window.__sxVisCleanup(); window.__sxVisCleanup = null; }
        if (window.__sxScrollUnlock) { window.__sxScrollUnlock(); window.__sxScrollUnlock = null; }
        if (window.__sxCamStop) window.__sxCamStop();
        root.remove();
      };
    });
    var hb = root.querySelector('#sxhomebtn');
    if (hb) hb.onclick = function () { openMod('home'); };
    var rf = root.querySelector('#sxrf');
    if (rf) rf.onclick = function () {
      rf.classList.add('xspin');
      refCur(false, function () { if (rf) rf.classList.remove('xspin'); });
    };
    var bk = root.querySelector('#sxbk');
    if (bk) bk.onclick = function () {
      S.focusId = '';
      S._auditSig = '';
      if (S.backStack.length) {
        var prev = S.backStack.pop();
        S.mod = prev.mod; S.av = prev.av || S.av;
        draw({ nav: true });
        if (S.mod === 'audit') auditPollTick();
        return;
      }
      if (S.mod === 'audit' && S.av === 'd') { S.av = 'r'; draw({ nav: true }); auditPollTick(); return; }
      if (S.mod === 'audit' && S.av === 'r') { S.av = 't'; draw({ nav: true }); auditPollTick(); return; }
      if (S.mod === 'parcel' && S.psView === 'detail') { S.psView = 'tasks'; draw({ nav: true }); return; }
      openMod('home');
    };

    root.querySelectorAll('[data-mod]').forEach(function (e) { e.onclick = function () { openMod(e.getAttribute('data-mod')); }; });
    root.querySelectorAll('[data-per]').forEach(function (e) { e.onclick = function () { S.per = e.getAttribute('data-per'); draw(); }; });
    root.querySelectorAll('[data-rf]').forEach(function (e) { e.onclick = function () { S.rf = e.getAttribute('data-rf'); S.rPage = 1; draw(); }; });
    root.querySelectorAll('[data-pt]').forEach(function (e) {
      e.onclick = function () {
        var nextPt = e.getAttribute('data-pt');
        S.pt = nextPt;
        draw();
        if (nextPt === 'A' && S.r && S.r.target_id && (S.aaAtId !== S.r.target_id || S.aaErr)) {
          loadAutoAdd(S.r.target_id);
        }
      };
    });
    root.querySelectorAll('[data-aa-qr]').forEach(function (e) {
      e.onclick = function (ev) {
        ev.stopPropagation();
        showAutoAddQrModal(e.getAttribute('data-aa-qr'));
      };
    });
    root.querySelectorAll('[data-brt]').forEach(function (e) { e.onclick = function () { S.brTab = e.getAttribute('data-brt'); draw(); }; });
    root.querySelectorAll('[data-tid]').forEach(function (e) { e.onclick = function () { var x = S.ts.find(function (k) { return k.validation_task_id === e.getAttribute('data-tid'); }); if (x) loadAuditRoutes(x); }; });
    root.querySelectorAll('[data-rid]').forEach(function (e) {
      e.onclick = function () {
        var rid = e.getAttribute('data-rid');
        var curTid = S.t && S.t.validation_task_id;
        var allPool = (curTid && S._vtAllRs && S._vtAllRs[curTid]) || [];
        var x = S.rs.find(function (k) { return k.target_id === rid; })
          || allPool.find(function (k) { return k.target_id === rid; });
        if (x) loadAuditDetail(x);
      };
    });
    root.querySelectorAll('[data-print]').forEach(function (e) {
      e.onclick = function (ev) {
        ev.stopPropagation();
        var atId = e.getAttribute('data-print');
        toast('Gerando Print ' + atId + '...');
        api('/spx_delivery/admin/assignment/assignment_task/print?assignment_task_id=' + encodeURIComponent(atId))
          .then(function (d) { if (d && d.url) showPrintModal(atId, d.url); else toast('Print indisponivel'); })
          .catch(function (err) { toast('Erro print: ' + err.message); });
      };
    });
    root.querySelectorAll('[data-br]').forEach(function (e) {
      e.onclick = function () {
        S.backStack.push({ mod: S.mod, av: S.av });
        openBr(e.getAttribute('data-br'));
      };
    });
    root.querySelectorAll('[data-brr]').forEach(function (e) { e.onclick = function () { S.backStack.push({ mod: S.mod, av: S.av }); openBr(e.getAttribute('data-brr')); }; });
    root.querySelectorAll('[data-cp]').forEach(function (e) { e.onclick = function (ev) { ev.stopPropagation(); cpTxt(e.getAttribute('data-cp')); }; });
    root.querySelectorAll('[data-exp]').forEach(function (e) { e.onclick = function () { var k = e.getAttribute('data-exp'); S.brExp[k] = !S.brExp[k]; draw(); }; });

    var on = function (id, fn) { var el = root.querySelector('#' + id); if (el) el.onclick = fn; };
    on('sxhomego', function () { if (S.homeBr.trim()) { S.backStack.push({ mod: 'home', av: 't' }); openBr(S.homeBr.trim()); S.homeBr = ''; } });
    on('sxhomecam', function () { openCamera(function (c) { S.backStack.push({ mod: 'home', av: 't' }); openBr(c); }); });
    function filterConfBr(val) {
      var q = String(val != null ? val : S.pq).trim();
      S.pq = q;
      if (!q) { draw(); return; }
      var ql = q.toLowerCase();
      var hasIn = function (arr) {
        return (arr || []).some(function (p) { return p && (p.shipment_id || '').toLowerCase().indexOf(ql) >= 0; });
      };
      var curArr = S.pt === 'S' ? S.sl : (S.pt === 'M' ? S.ml : S.aaList);
      if (!hasIn(curArr)) {
        if (hasIn(S.sl)) { S.pt = 'S'; toast('Encontrado em Scanned'); }
        else if (hasIn(S.ml)) { S.pt = 'M'; toast('Encontrado em Missing / Error'); }
        else if (S.r && S.aaAtId === S.r.target_id && hasIn(S.aaList)) { S.pt = 'A'; toast('Encontrado em Divergência'); }
        else toast('BR não encontrado nesta conferência');
      }
      draw();
    }
    on('sxpqgo', function () { filterConfBr(S.pq); });
    on('sxpqcam', function () { openCamera(function (c) { filterConfBr(c); }); });
    on('sxcpall', function () { cpTxt(S.ml.map(function (p) { return p.shipment_id; }).join('\n')); });
    on('sxaa-cpall', function () { cpTxt(S.aaList.map(function (o) { return o.shipment_id; }).join('\n')); });
    on('sxaa-ref', function () { if (S.r && S.r.target_id) loadAutoAdd(S.r.target_id); });
    on('sxcpbr', function () { cpTxt(S.brId); });
    on('sxbrgo', function () { if (S.brIn.trim()) openBr(S.brIn.trim()); });
    on('sxbrclear', function () {
      S.brIn = '';
      var el = root.querySelector('#sxbr'), cl = root.querySelector('#sxbrclear');
      if (el) { el.value = ''; el.focus(); }
      if (cl) cl.style.display = 'none';
    });
    on('sxbrcam', function () { openCamera(function (c) { openBr(c); }); });
    on('sxbexp', function () { S.brAllExp = !S.brAllExp; draw(); });
    on('sxbrev', function () { S.brRev = !S.brRev; draw(); });
    on('sxpath-tog', function () { S.brPathOpen = !S.brPathOpen; draw(); });

    // EAH
    on('sxeahgo', function () { if (S.eahIn.trim()) scanEahBr(S.eahIn); });
    on('sxeahclear', function () {
      S.eahIn = '';
      var el = root.querySelector('#sxeahbr'), cl = root.querySelector('#sxeahclear');
      if (el) { el.value = ''; el.focus(); }
      if (cl) cl.style.display = 'none';
    });
    on('sxeahcam', function () { openCamera(function (c) { scanEahBr(c); }); });
    on('sxeahreset', resetEahFlow);
    on('sxeahclrlog', function () { S.eahLog = []; draw(); });
    on('sxeahconf', function () { if (S.eahSelRid) pickEahReason(S.eahSelRid); });
    var eahReqIn = root.querySelector('#sxeahreq');
    if (eahReqIn) {
      eahReqIn.oninput = function (e) {
        S.eahReasonQ = e.target.value;
        S.focusId = 'sxeahreq';
        draw();
      };
    }
    root.querySelectorAll('[data-eah-pt]').forEach(function (e) {
      e.onclick = function () {
        S.eahPickTab = e.getAttribute('data-eah-pt');
        S.focusId = '';
        draw();
      };
    });
    root.querySelectorAll('[data-eah-sel]').forEach(function (e) {
      e.onclick = function () {
        S.eahSelRid = e.getAttribute('data-eah-sel');
        S.focusId = '';
        draw();
      };
    });
    root.querySelectorAll('[data-eah-r]').forEach(function (e) {
      e.onclick = function () { pickEahReason(e.getAttribute('data-eah-r')); };
    });
    root.querySelectorAll('[data-eah-act]').forEach(function (e) {
      e.onclick = function () { actEah(e.getAttribute('data-eah-act')); };
    });
    var eahCmtEl = root.querySelector('#sxeahcmt');
    if (eahCmtEl) {
      eahCmtEl.oninput = function (e) {
        S.eahComment = e.target.value;
        var subBtn = root.querySelector('#sxeahsub');
        if (subBtn) {
          var readyCnt = (S.eahFiles || []).filter(function (f) { return f && f.url && f.status !== 'uploading' && f.status !== 'error'; }).length;
          var ok = S.eahUploadCount === 0 && (!S.eahReqComment || String(S.eahComment || '').trim().length > 0) && (!S.eahReqAttach || readyCnt > 0);
          subBtn.style.opacity = ok ? '1' : '.48';
        }
      };
    }
    var eahFcam = root.querySelector('#sxeahfcam');
    var eahFgal = root.querySelector('#sxeahfgal');
    on('sxeahbcam', function () { if (eahFcam) eahFcam.click(); });
    on('sxeahbgal', function () { if (eahFgal) eahFgal.click(); });
    if (eahFcam) eahFcam.onchange = function (e) { if (e.target.files && e.target.files.length) uploadEahFiles(e.target.files); e.target.value = ''; };
    if (eahFgal) eahFgal.onchange = function (e) { if (e.target.files && e.target.files.length) uploadEahFiles(e.target.files); e.target.value = ''; };
    root.querySelectorAll('[data-eah-rmf]').forEach(function (e) {
      e.onclick = function () {
        var idx = parseInt(e.getAttribute('data-eah-rmf'), 10);
        if (isNaN(idx) || idx < 0 || idx >= S.eahFiles.length) return;
        var rem = S.eahFiles.splice(idx, 1)[0];
        if (rem && rem.preview && window.URL && URL.revokeObjectURL) {
          try { URL.revokeObjectURL(rem.preview); } catch (_) {}
        }
        syncEahUploadState();
        draw({ silent: true });
      };
    });
    root.querySelectorAll('[data-eaht]').forEach(function (e) {
      e.onclick = function () {
        S.eahTab = e.getAttribute('data-eaht');
        if (S.eahTab === 'spx' && !S.eahHist.length) loadEahHistory();
        draw();
      };
    });

    // Filtros e busca - Lista de VTs
    root.querySelectorAll('[data-vts]').forEach(function (e) {
      e.onclick = function () { S.vtStatus = e.getAttribute('data-vts'); loadAuditTasks(); };
    });
    on('sxvtfltb', function () { S.vtFltOpen = !S.vtFltOpen; draw(); });
    on('sxvtgo', function () { loadAuditTasks(); });
    on('sxvtcam', function () { openCamera(function (c) { S.vq = c; loadAuditTasks(); }); });
    on('sxvtapply', function () { S.vtFltOpen = false; loadAuditTasks(); });
    on('sxvtreset', function () {
      S.vq = ''; S.vtStatus = ''; S.vtStart = ''; S.vtEnd = ''; S.vtAt = ''; S.vtBr = ''; S.per = 'ALL';
      loadAuditTasks();
    });

    // Filtros e busca - VT Detail (AT/TO)
    on('sxrfltb', function () { S.rFltOpen = !S.rFltOpen; draw(); });
    on('sxrgo', function () {
      var q = S.rq.trim().toUpperCase();
      if (q.indexOf('BR') === 0) { S.rBr = q; loadAuditRoutes(S.t, true); }
      else draw();
    });
    on('sxrcam', function () {
      openCamera(function (c) {
        var u = String(c || '').toUpperCase();
        if (u.indexOf('BR') === 0) { S.rBr = u; S.rq = u; loadAuditRoutes(S.t, true); }
        else { S.rq = u; draw(); }
      });
    });
    on('sxrapply', function () {
      S.rFltOpen = false;
      if (S.rBr.trim()) loadAuditRoutes(S.t, true);
      else draw();
    });
    on('sxrreset', function () {
      S.rq = ''; S.rBr = ''; S.rCage = ''; S.rOp = ''; S.rRevalOp = ''; S.rRevalCnt = ''; S.rStart = ''; S.rf = 'ALL';
      loadAuditRoutes(S.t, false);
    });

    function bindSel(id, key) {
      var el = root.querySelector('#' + id);
      if (el) el.onchange = function (e) { S[key] = e.target.value; draw(); };
    }
    bindSel('sxrop', 'rOp');
    bindSel('sxrrevop', 'rRevalOp');
    bindSel('sxrrevcnt', 'rRevalCnt');

    root.querySelectorAll('[data-pg]').forEach(function (e) {
      e.onclick = function () {
        if (e.disabled) return;
        var pts = e.getAttribute('data-pg').split(':');
        var k = pts[0], pg = Math.max(1, parseInt(pts[1], 10) || 1);
        if (k === 'vt') { S.vtPage = pg; loadAuditTasks(); }
        else { S.rPage = pg; loadAuditRoutes(S.t, true); }
      };
    });
    root.querySelectorAll('[data-pgsz]').forEach(function (e) {
      e.onchange = function (ev) {
        var k = e.getAttribute('data-pgsz'), sz = parseInt(ev.target.value, 10) || 24;
        if (k === 'vt') { S.vtCount = sz; S.vtPage = 1; loadAuditTasks(); }
        else { S.rCount = sz; S.rPage = 1; loadAuditRoutes(S.t, true); }
      };
    });
    function jumpPg(k) {
      var tot = k === 'vt' ? S.vtTotal : S.rTotal;
      var cnt = k === 'vt' ? S.vtCount : S.rCount;
      var maxP = Math.max(1, Math.ceil((tot || 0) / (cnt || 24)));
      var val = parseInt((k === 'vt' ? S.vtGo : S.rGo), 10);
      if (!val || val < 1) val = 1;
      if (val > maxP) val = maxP;
      if (k === 'vt') { S.vtPage = val; S.vtGo = ''; loadAuditTasks(); }
      else { S.rPage = val; S.rGo = ''; loadAuditRoutes(S.t, true); }
    }
    root.querySelectorAll('[data-pggo]').forEach(function (e) {
      e.onclick = function () { jumpPg(e.getAttribute('data-pggo')); };
    });

    function bindIn(id, key, onEnt, liveDraw) {
      var el = root.querySelector('#' + id);
      if (!el) return;
      el.oninput = function (e) { S[key] = e.target.value; S.focusId = liveDraw ? id : ''; if (liveDraw) draw(); };
      el.onblur = function () { if (S.focusId === id) S.focusId = ''; };
      if (onEnt) el.onkeydown = function (e) { if (e.key === 'Enter') { S.focusId = ''; el.blur(); onEnt(); } };
      if (S.focusId === id && liveDraw) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (_) {} }
    }
    bindIn('sxpg-vt', 'vtGo', function () { jumpPg('vt'); }, false);
    bindIn('sxpg-r', 'rGo', function () { jumpPg('r'); }, false);
    bindIn('sxvq', 'vq', function () { S.vtPage = 1; loadAuditTasks(); }, false);
    bindIn('sxvtat', 'vtAt', function () { S.vtPage = 1; loadAuditTasks(); }, false);
    bindIn('sxvtbr', 'vtBr', function () { S.vtPage = 1; loadAuditTasks(); }, false);
    bindIn('sxvtst', 'vtStart', null, false);
    bindIn('sxvten', 'vtEnd', null, false);
    bindIn('sxrq', 'rq', function () {
      var q = S.rq.trim().toUpperCase();
      if (q.indexOf('BR') === 0) { S.rBr = q; S.rPage = 1; loadAuditRoutes(S.t, true); }
      else { S.rPage = 1; draw(); }
    }, false);
    bindIn('sxrbr', 'rBr', function () { S.rPage = 1; loadAuditRoutes(S.t, true); }, false);
    bindIn('sxrcage', 'rCage', function () { S.rPage = 1; draw(); }, false);
    bindIn('sxrst', 'rStart', function () { S.rPage = 1; draw(); }, false);
    bindIn('sxpq', 'pq', function () { filterConfBr(S.pq); }, false);
    bindIn('sxbr', 'brIn', function () { if (S.brIn.trim()) openBr(S.brIn.trim()); }, false);
    var brEl = root.querySelector('#sxbr'), brCl = root.querySelector('#sxbrclear');
    if (brEl && brCl) {
      var prevOnIn = brEl.oninput;
      brEl.oninput = function (e) { if (prevOnIn) prevOnIn(e); brCl.style.display = e.target.value ? 'flex' : 'none'; };
    }
    bindIn('sxeahbr', 'eahIn', function () { if (S.eahIn.trim()) scanEahBr(S.eahIn); }, false);
    var eahEl = root.querySelector('#sxeahbr'), eahCl = root.querySelector('#sxeahclear');
    if (eahEl && eahCl) {
      var prevEahIn = eahEl.oninput;
      eahEl.oninput = function (e) { if (prevEahIn) prevEahIn(e); eahCl.style.display = e.target.value ? 'flex' : 'none'; };
    }
    bindIn('sxhomebr', 'homeBr', function () { if (S.homeBr.trim()) { S.backStack.push({ mod: 'home', av: 't' }); openBr(S.homeBr.trim()); S.homeBr = ''; } }, false);
    bindIn('sxpsin', 'psIn', function () { if (S.psIn.trim()) submitParcelScan(S.psIn); }, false);
    root.querySelectorAll('[data-pstid]').forEach(function (e) {
      e.onclick = function () {
        var tid = e.getAttribute('data-pstid');
        var tk = S.psTasks.find(function (x) { return x.task_id === tid; });
        if (tk) loadParcelDetail(tk, false);
      };
    });
    root.querySelectorAll('[data-psmode]').forEach(function (e) {
      e.onclick = function () { S.psCamMode = e.getAttribute('data-psmode'); draw({ silent: true }); };
    });
    root.querySelectorAll('[data-pstab]').forEach(function (e) {
      e.onclick = function () { S.psTab = e.getAttribute('data-pstab'); draw({ silent: true }); };
    });
    on('sxps-snd', function () {
      S.psSound = !S.psSound;
      if (S.psSound) { unlockParcelAudio(); playParcelTone('delivery'); }
      draw({ silent: true });
    });
    on('sxpscam', function () { openParcelCamera(); });
    on('sxpsgo', function () { if (S.psIn.trim() && !S.psBusy) submitParcelScan(S.psIn); });
    on('sxps-clr', function () { S.psFeed = []; S.psLast = null; draw({ silent: true }); });
  }

  function openMod(mod) {
    S._scroll[S.mod] = bd.scrollTop;
    S.mod = mod; S.er = ''; S.focusId = '';
    var savedY = S._scroll[mod] || 0;
    if (mod === 'home') {
      draw({ nav: true, keepScroll: savedY });
    } else if (mod === 'audit') {
      if (S.av === 'd' && S.r) { draw({ nav: true, keepScroll: savedY }); loadAuditDetail(S.r, true); }
      else if (S.av === 'r' && S.t) { draw({ nav: true, keepScroll: savedY }); loadAuditRoutes(S.t, true, true); }
      else if (S.ts.length) { draw({ nav: true, keepScroll: savedY }); loadAuditTasks(true); }
      else { loadAuditTasks(false); }
    } else if (mod === 'eah') {
      if (!S.eahHist.length) loadEahHistory();
      draw({ nav: true, keepScroll: savedY });
    } else if (mod === 'parcel') {
      if (S.psView === 'detail' && S.psTask) { draw({ nav: true, keepScroll: savedY }); loadParcelDetail(S.psTask, true); }
      else if (S.psTasks.length) { draw({ nav: true, keepScroll: savedY }); loadParcelTasks(S.psTaskPage, true); }
      else { loadParcelTasks(1, false); }
    } else {
      draw({ nav: true, keepScroll: savedY });
    }
  }

  function refCur(silent, onDone) {
    if (S.mod === 'audit') {
      if (S.av === 't') loadAuditTasks(!!silent, onDone);
      else if (S.av === 'r' && S.t) loadAuditRoutes(S.t, true, !!silent, onDone);
      else if (S.av === 'd' && S.r) loadAuditDetail(S.r, !!silent, onDone);
      else if (onDone) onDone();
    } else if (S.mod === 'order' && S.brId) {
      openBr(S.brId, onDone);
    } else if (S.mod === 'eah') {
      loadEahHistory(onDone);
    } else if (S.mod === 'parcel') {
      if (S.psView === 'detail' && S.psTask) loadParcelDetail(S.psTask, !!silent, onDone);
      else loadParcelTasks(S.psTaskPage, !!silent, onDone);
    } else if (onDone) {
      onDone();
    }
  }

  function updateSyncBadge() {
    var el = hd.querySelector('.xs-sync');
    if (el) el.textContent = S.sync;
  }

  function loadAuditTasks(silent, onDone) {
    if (!silent && !S.ts.length) { S.ld = true; S.er = ''; draw({ nav: true }); }
    var qs = ['page_no=' + (S.vtPage || 1), 'count=' + (S.vtCount || 24)];
    var q = S.vq.trim().toUpperCase();
    if (q.indexOf('VT') === 0) qs.push('validation_task_id=' + encodeURIComponent(q));
    else if (q.indexOf('AT') === 0 || q.indexOf('TO') === 0) qs.push('target_id=' + encodeURIComponent(q));
    else if (q.indexOf('BR') === 0) qs.push('shipment_id=' + encodeURIComponent(q));
    if (S.vtAt.trim()) qs.push('target_id=' + encodeURIComponent(S.vtAt.trim().toUpperCase()));
    if (S.vtBr.trim()) qs.push('shipment_id=' + encodeURIComponent(S.vtBr.trim().toUpperCase()));
    if (S.vtStatus) qs.push('task_status=' + encodeURIComponent(S.vtStatus));
    if (S.vtStart) qs.push('validation_start_time=' + Math.floor(new Date(S.vtStart + 'T00:00:00').getTime() / 1000));
    if (S.vtEnd) qs.push('validation_end_time=' + Math.floor(new Date(S.vtEnd + 'T23:59:59').getTime() / 1000));
    api('/api/in-station/lmhub/audit/task/list?' + qs.join('&')).then(function (d) {
      if (silent && (S.mod !== 'audit' || S.av !== 't')) return;
      var list = (d && d.list || []).map(function (t) { t._p = getVtPeriod(t.create_time); return t; });
      var tot = (d && d.total != null) ? d.total : list.length;
      var sig = tot + '|' + list.map(function (t) {
        return [t.validation_task_id, t.validation_task_status, t.validated_target_qty, t.total_target_qty, t.scanned_parcel_qty, t.total_initial_parcel_qty || t.initial_qty, t.total_final_parcel_qty || t.final_qty].join(':');
      }).join(';');
      S.sync = nowS();
      S.ts = list; S.vtTotal = tot; S.er = ''; S.ld = false;
      if (silent && sig === S._auditSig) { updateSyncBadge(); return; }
      S._auditSig = sig;
      draw({ silent: !!silent });
    }).catch(function (e) {
      S.ld = false;
      if (!silent) { S.er = e.message; draw(); }
    }).finally(function () { if (onDone) onDone(); });
  }

  function loadAuditRoutes(t, keepFilters, silent, onDone) {
    var reqTid = t.validation_task_id;
    if (!silent) {
      var isNewTask = !S.t || S.t.validation_task_id !== reqTid || S.av !== 'r';
      S.t = t; S.av = 'r'; S._auditSig = '';
      if (!keepFilters) {
        S.rf = 'ALL'; S.rq = ''; S.rBr = ''; S.rCage = ''; S.rOp = ''; S.rRevalOp = ''; S.rRevalCnt = ''; S.rStart = ''; S.rFltOpen = false;
        S.rPage = 1; S.rGo = '';
      }
      if (!keepFilters || isNewTask) { S.ld = true; S.er = ''; draw({ nav: true }); }
    }
    var qs = ['page_no=' + (S.rPage || 1), 'count=' + (S.rCount || 24), 'task_id=' + encodeURIComponent(reqTid)];
    if (S.rBr.trim()) qs.push('shipment_id=' + encodeURIComponent(S.rBr.trim().toUpperCase()));
    api('/api/in-station/lmhub/audit/target/list?' + qs.join('&')).then(function (d) {
      if (silent && (S.mod !== 'audit' || S.av !== 'r' || !S.t || S.t.validation_task_id !== reqTid)) return;
      var meta = { all_qty: d.all_qty, validated_qty: d.validated_qty, not_validate_qty: d.not_validate_qty, in_progress_qty: d.in_progress_qty, deviated_qty: d.deviated_qty };
      var rs = d.list || [];
      var rTot = d.total != null ? d.total : (d.all_qty != null ? d.all_qty : rs.length);
      var sig = [rTot, meta.all_qty, meta.validated_qty, meta.not_validate_qty, meta.in_progress_qty, meta.deviated_qty].join(':')
        + '|' + rs.map(function (r) {
          return [r.target_id, r.validation_status, r.scanned_parcel_qty, r.initial_qty, r.final_qty, r.missing_qty, r.missort_qty, r.duplicate_qty, r.revalidation_count || r.revalidated_count || 0].join(':');
        }).join(';');
      S.sync = nowS();
      S.meta = meta; S.rs = rs; S.rTotal = rTot; S.er = ''; S.ld = false;
      if (!S._vtOpsMap) S._vtOpsMap = {};
      if (!S._vtRevalOpsMap) S._vtRevalOpsMap = {};
      if (!S._vtOpsBusy) S._vtOpsBusy = {};
      if (!S._vtOpsMap[reqTid] && !S._vtOpsBusy[reqTid] && rTot > rs.length) {
        loadVtOps(reqTid, rTot);
      }
      if (silent && sig === S._auditSig) { updateSyncBadge(); return; }
      S._auditSig = sig;
      draw({ silent: !!silent });
    }).catch(function (e) {
      S.ld = false;
      if (!silent) { S.er = e.message; draw(); }
    }).finally(function () { if (onDone) onDone(); });
  }

  function loadVtOps(reqTid, total) {
    S._vtOpsBusy[reqTid] = true;
    var pageSize = 50;
    var totalPages = Math.min(25, Math.ceil((total || 0) / pageSize));
    var tidEnc = encodeURIComponent(reqTid);
    var ops = {}, revOps = {}, seen = {}, allRows = [];
    var pages = [];
    for (var p = 1; p <= totalPages; p++) pages.push(p);
    function nextBatch(idx) {
      if (idx >= pages.length) return Promise.resolve();
      var batch = pages.slice(idx, idx + 4);
      return Promise.all(batch.map(function (pg) {
        return api('/api/in-station/lmhub/audit/target/list?page_no=' + pg + '&count=' + pageSize + '&task_id=' + tidEnc)
          .then(function (dp) { return (dp && dp.list) || []; })
          .catch(function () { return []; });
      })).then(function (lists) {
        lists.forEach(function (lst) {
          lst.forEach(function (r) {
            if (!r) return;
            if (r.target_id && !seen[r.target_id]) { seen[r.target_id] = true; allRows.push(r); }
            if (r.validation_operator) ops[r.validation_operator] = true;
            if (r.revalidation_operator) revOps[r.revalidation_operator] = true;
          });
        });
        return nextBatch(idx + 4);
      });
    }
    nextBatch(0).then(function () {
      if (!S._vtAllRs) S._vtAllRs = {};
      S._vtAllRs[reqTid] = allRows;
      S._vtOpsMap[reqTid] = Object.keys(ops).sort();
      S._vtRevalOpsMap[reqTid] = Object.keys(revOps).sort();
      S._vtOpsBusy[reqTid] = false;
      if (S.mod === 'audit' && S.av === 'r' && S.t && S.t.validation_task_id === reqTid) {
        draw({ silent: true });
      }
    }).catch(function () {
      S._vtOpsBusy[reqTid] = false;
    });
  }

  function loadAuditDetail(r, silent, onDone, initTab) {
    var reqTid = S.t && S.t.validation_task_id;
    var reqRid = r.target_id;
    var isSameAt = S.r && S.r.target_id === reqRid && S.av === 'd';
    if (!silent && !isSameAt) {
      S.r = r; S.av = 'd'; S.pq = ''; S.pt = initTab || 'S'; S._auditSig = ''; S.ld = true; S.er = '';
      S.aaAtId = ''; S.aaLd = false; S.aaErr = ''; S.aaList = []; S.aaDelivTotal = 0; S.aaAuditValid = 0; S.aaSync = '';
      draw({ nav: true });
    }
    var tid = encodeURIComponent(reqTid), rid = encodeURIComponent(reqRid);
    Promise.all([
      api('/api/in-station/lmhub/audit/target/view?validation_task_id=' + tid + '&target_id=' + rid + '&audit_target_type=2'),
      api('/api/in-station/lmhub/audit/parcel/list?validation_task_id=' + tid + '&target_id=' + rid + '&audit_target_type=2&page_no=1&count=500&result_list=5,10'),
      api('/api/in-station/lmhub/audit/parcel/list?validation_task_id=' + tid + '&target_id=' + rid + '&audit_target_type=2&page_no=1&count=500&parcel_scan_status=2')
    ]).then(function (a) {
      if (silent && (S.mod !== 'audit' || S.av !== 'd' || !S.r || S.r.target_id !== reqRid)) return;
      var tv = a[0] || {};
      var ml = a[1].list || [], mt = a[1].total != null ? a[1].total : ml.length;
      var sl = a[2].list || [], st = a[2].total != null ? a[2].total : sl.length;
      var sig = [tv.target_id, tv.validation_status, tv.scanned_qty || tv.scanned_parcel_qty, tv.total_qty || tv.initial_qty, tv.total_final_qty || tv.final_qty, tv.missing_qty, tv.missort_qty, tv.duplicate_qty, mt, st, ml.length, sl.length].join(':');
      S.sync = nowS();
      S.tv = tv; S.ml = ml; S.mt = mt; S.sl = sl; S.st = st; S.er = ''; S.ld = false;
      if (silent && sig === S._auditSig) { updateSyncBadge(); return; }
      S._auditSig = sig;
      draw({ silent: !!silent });
    }).catch(function (e) {
      S.ld = false;
      if (!silent) { S.er = e.message; draw(); }
    }).finally(function () { if (onDone) onDone(); });
  }

  function aaStatusInfo(o) {
    if (!o) return ['-', 'nt'];
    var st = Number(o.status);
    var ds = Number(o.display_status);
    if (Number(o.on_hold_reason) > 0) return ['On Hold', 'er'];
    if (st === 4 || ds === 4) return ['Delivered', 'ok'];
    if (st === 2 || ds === 2 || ds === 149) return ['Delivering', 'pr'];
    if (st === 1 || ds === 1) return ['LMHub_Assigning', 'nt'];
    if (st === 3 || ds === 3) return ['Assigned', 'pr'];
    return ['Status ' + (ds || st || '-'), 'nt'];
  }

  function isAuditValidForAutoAdd(p, atId) {
    if (!p || !p.shipment_id) return false;
    var s = Number(p.validation_status);
    var act = String(p.next_step_action || '').toLowerCase();
    var vsStr = String(p.validation_status_str || p.validation_status_name || p.result_desc || '').toUpperCase();
    if (vsStr === 'OK' || vsStr === 'ADD') return true;
    if (s === 4 || s === 5 || s === 10) return false;
    if (act.indexOf('duplic') >= 0 || act.indexOf('missort') >= 0 || act.indexOf('wrong') >= 0) return false;
    if (p.correct_target_id && atId && p.correct_target_id !== atId) return false;
    if (s === 1 || s === 2 || s === 3 || s === 6 || s === 7) return true;
    return false;
  }

  function fetchAllAssignedOrders(atId) {
    var out = [], seen = {}, pg = 1, maxPg = 50, total = 0;
    function step() {
      var url = '/spx_delivery/admin/assignment/assignment_task/detail/order/search?assignment_task_id='
        + encodeURIComponent(atId) + '&pageno=' + pg + '&count=100';
      return api(url).then(function (d) {
        var lst = (d && d.list) || [];
        if (d && d.total != null) total = Number(d.total) || 0;
        var added = 0;
        lst.forEach(function (o) {
          if (o && o.shipment_id && !seen[o.shipment_id]) {
            seen[o.shipment_id] = true;
            out.push(o);
            added++;
          }
        });
        if (!lst.length || !added || (total > 0 && out.length >= total) || pg >= maxPg) {
          return { list: out, total: total || out.length };
        }
        pg++;
        return step();
      });
    }
    return step();
  }

  function fetchAllAuditScanned(vtId, atId, initialList, initialTotal) {
    var out = (initialList || []).slice();
    var tot = Number(initialTotal) || out.length;
    if (!vtId || out.length >= tot) return Promise.resolve(out);
    var seen = {};
    out.forEach(function (p) { if (p && p.shipment_id) seen[p.shipment_id] = true; });
    var pg = 2, maxPg = 20;
    function step() {
      var url = '/api/in-station/lmhub/audit/parcel/list?validation_task_id=' + encodeURIComponent(vtId)
        + '&target_id=' + encodeURIComponent(atId) + '&audit_target_type=2&page_no=' + pg + '&count=500&parcel_scan_status=2';
      return api(url).then(function (d) {
        var lst = (d && d.list) || [];
        if (d && d.total != null) tot = Number(d.total) || tot;
        var added = 0;
        lst.forEach(function (p) {
          if (p && p.shipment_id && !seen[p.shipment_id]) {
            seen[p.shipment_id] = true;
            out.push(p);
            added++;
          }
        });
        if (!lst.length || !added || out.length >= tot || pg >= maxPg) return out;
        pg++;
        return step();
      });
    }
    return step();
  }

  function loadAutoAdd(atId) {
    if (!atId) return;
    var vtId = S.t && S.t.validation_task_id;
    S.aaAtId = atId;
    S.aaLd = true;
    S.aaErr = '';
    draw({ silent: true });
    Promise.all([
      fetchAllAssignedOrders(atId),
      fetchAllAuditScanned(vtId, atId, S.sl, S.st)
    ]).then(function (res) {
      if (!S.r || S.r.target_id !== atId) return;
      var deliv = res[0] || { list: [], total: 0 };
      var auditList = res[1] || [];
      var validMap = {};
      var validCount = 0;
      auditList.forEach(function (p) {
        if (isAuditValidForAutoAdd(p, atId) && !validMap[p.shipment_id]) {
          validMap[p.shipment_id] = true;
          validCount++;
        }
      });
      var extras = (deliv.list || []).filter(function (o) { return o && o.shipment_id && !validMap[o.shipment_id]; });
      extras.sort(function (a, b) {
        var sa = a.sequence != null ? Number(a.sequence) : 999999;
        var sb = b.sequence != null ? Number(b.sequence) : 999999;
        return sa - sb;
      });
      S.aaList = extras;
      S.aaDelivTotal = deliv.total || (deliv.list || []).length;
      S.aaAuditValid = validCount;
      S.aaSync = nowS();
      S.aaLd = false;
      S.aaErr = '';
      draw({ silent: true });
    }).catch(function (e) {
      if (!S.r || S.r.target_id !== atId) return;
      S.aaLd = false;
      S.aaErr = e && e.message ? e.message : 'Falha na requisição';
      draw({ silent: true });
    });
  }

  function showAutoAddQrModal(startBr) {
    var list = S.aaList || [];
    if (!list.length) return;
    var idx = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i].shipment_id === startBr) { idx = i; break; }
    }
    var old = document.getElementById('spx-aa-qr-modal');
    if (old) old.remove();
    var m = document.createElement('div');
    m.id = 'spx-aa-qr-modal';
    m.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.72);display:flex;align-items:center;justify-content:center;padding:16px;';
    function paint() {
      var o = list[idx];
      var br = o.shipment_id;
      var asi = aaStatusInfo(o);
      var qrUrl = 'https://quickchart.io/qr?size=280&margin=2&text=' + encodeURIComponent(br);
      m.innerHTML = '<div style="width:100' + P + ';max-width:340px;background:#FFFFFF;border-radius:10px;padding:16px;color:#111827;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;box-shadow:0 16px 40px rgba(0,0,0,.28);">'
        + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">'
        + '<span style="font-size:13px;font-weight:600;color:#525866;">Divergência ' + (idx + 1) + ' / ' + list.length + '</span>'
        + '<button type="button" id="sx-aaq-cls" style="border:1px solid #E5E7EB;background:#F9FAFB;color:#111827;border-radius:6px;padding:4px 10px;font-size:12.5px;font-weight:600;">Fechar</button>'
        + '</div>'
        + '<div style="background:#FFFFFF;border:1px solid #E5E7EB;border-radius:8px;padding:12px;text-align:center;">'
        + '<img src="' + esc(qrUrl) + '" alt="' + esc(br) + '" style="width:220px;height:220px;object-fit:contain;display:block;margin:0 auto;">'
        + '</div>'
        + '<div style="margin-top:12px;text-align:center;">'
        + '<div style="font-size:16px;font-weight:700;letter-spacing:.3px;font-variant-numeric:tabular-nums;color:#111827;word-break:break-all;">' + esc(br) + '</div>'
        + '<div style="margin-top:4px;font-size:12px;color:#525866;">' + (o.sequence != null ? ('Seq ' + esc(o.sequence) + ' &bull; ') : '') + esc(asi[0]) + '</div>'
        + '</div>'
        + '<div style="display:flex;gap:8px;margin-top:14px;">'
        + '<button type="button" id="sx-aaq-prev" ' + (idx === 0 ? 'disabled ' : '') + 'style="flex:1;min-height:40px;border:1px solid #D1D5DB;background:#FFFFFF;color:#111827;border-radius:6px;font-size:13px;font-weight:600;opacity:' + (idx === 0 ? '.4' : '1') + ';">Anterior</button>'
        + '<button type="button" id="sx-aaq-cp" style="min-height:40px;padding:0 14px;border:1px solid #D1D5DB;background:#F3F4F6;color:#111827;border-radius:6px;font-size:13px;font-weight:600;">Copiar</button>'
        + '<button type="button" id="sx-aaq-next" ' + (idx >= list.length - 1 ? 'disabled ' : '') + 'style="flex:1;min-height:40px;border:1px solid #111827;background:#111827;color:#FFFFFF;border-radius:6px;font-size:13px;font-weight:600;opacity:' + (idx >= list.length - 1 ? '.4' : '1') + ';">Próximo</button>'
        + '</div></div>';
      m.querySelector('#sx-aaq-cls').onclick = function () { m.remove(); };
      m.querySelector('#sx-aaq-cp').onclick = function () { cpTxt(br); };
      m.querySelector('#sx-aaq-prev').onclick = function () { if (idx > 0) { idx--; paint(); } };
      m.querySelector('#sx-aaq-next').onclick = function () { if (idx < list.length - 1) { idx++; paint(); } };
    }
    m.onclick = function (ev) { if (ev.target === m) m.remove(); };
    paint();
    document.body.appendChild(m);
  }

  function auditPollTick() {
    if (S.mod !== 'audit' || S.ld || S._bgBusy || document.hidden) return;
    if (S.vtFltOpen || S.rFltOpen) return;
    if (document.getElementById('spx-print-modal') || document.getElementById('spx-aa-qr-modal') || document.querySelector('.xcam')) return;
    var act = document.activeElement;
    if (act && root.contains(act) && (act.tagName === 'INPUT' || act.tagName === 'SELECT')) return;
    S._bgBusy = true;
    refCur(true, function () { S._bgBusy = false; });
  }

  function sxPickCluster(arr) {
    for (var i = 0; i < arr.length; i++) {
      var v = arr[i];
      if (v === undefined || v === null) continue;
      var s = String(v).trim();
      if (!s || s === '-' || s === 'N/A' || s === 'null' || s === 'undefined') continue;
      return s;
    }
    return '';
  }

  function sxFindByKeyRe(obj, re) {
    if (!obj || typeof obj !== 'object') return '';
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (re.test(k) && obj[k] != null && typeof obj[k] !== 'object') {
        var s = String(obj[k]).trim();
        if (s && s !== '-' && s !== 'null' && s !== 'undefined') return s;
      }
    }
    return '';
  }

  function sxGetStationClusters(stationId) {
    if (!stationId) return Promise.resolve([]);
    if (!S._stationClusterCache) S._stationClusterCache = {};
    if (S._stationClusterCache[stationId]) return S._stationClusterCache[stationId];
    var p = api('/api/spx/smartsorting/zone/lm_cluster/station_cluster?station_id=' + encodeURIComponent(stationId))
      .then(function (d) { return (d && d.cluster_list) || []; })
      .catch(function () { return []; });
    S._stationClusterCache[stationId] = p;
    return p;
  }

  function sxPointInRing(lng, lat, ring) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1];
      var xj = ring[j][0], yj = ring[j][1];
      var intersect = ((yi > lat) !== (yj > lat)) && (lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function sxMatchClusterByGeo(lat, lng, clusters) {
    if (!lat || !lng || !clusters || !clusters.length) return '';
    for (var i = 0; i < clusters.length; i++) {
      var c = clusters[i];
      var geo = c && c.cluster_geo_info;
      if (!geo || !geo.coordinates) continue;
      if (geo.type === 'Polygon' && geo.coordinates.length) {
        if (sxPointInRing(lng, lat, geo.coordinates[0])) return c.cluster_name || '';
      } else if (geo.type === 'MultiPolygon') {
        for (var p = 0; p < geo.coordinates.length; p++) {
          var poly = geo.coordinates[p];
          if (poly && poly.length && sxPointInRing(lng, lat, poly[0])) return c.cluster_name || '';
        }
      }
    }
    return '';
  }

  function resolveBrCluster(clean, inf, trd, rec) {
    var bi = (inf && inf.basic_info) || {};
    var fi = (inf && inf.forward_info) || {};
    var buyer = (trd && trd.buyer_info) || {};

    var direct = sxPickCluster([
      fi.cluster_name, fi.cluster, fi.forward_driver_zone_name, fi.driver_zone_name, fi.zone_name,
      bi.cluster_name, bi.cluster, bi.driver_zone_name,
      sxFindByKeyRe(fi, /cluster|zone_name/i),
      sxFindByKeyRe(bi, /cluster|zone_name/i)
    ]);
    if (direct) return Promise.resolve(direct);

    var lat = Number(buyer.buyer_geo_lat || 0);
    var lng = Number(buyer.buyer_geo_lng || 0);
    if ((!lat || !lng) && rec && rec.recipient) {
      var ohList = Array.isArray(rec.recipient.On_Hold) ? rec.recipient.On_Hold : [];
      for (var oi = 0; oi < ohList.length; oi++) {
        var gl = ohList[oi] && ohList[oi].geo_location;
        if (gl && Number(gl.recipient_lat) && Number(gl.recipient_lng)) {
          lat = Number(gl.recipient_lat);
          lng = Number(gl.recipient_lng);
          break;
        }
      }
      if ((!lat || !lng) && rec.recipient.Delivered && rec.recipient.Delivered.geo_location) {
        var dgl = rec.recipient.Delivered.geo_location;
        if (Number(dgl.recipient_lat) && Number(dgl.recipient_lng)) {
          lat = Number(dgl.recipient_lat);
          lng = Number(dgl.recipient_lng);
        }
      }
    }
    var updPath = Array.isArray(bi.update_order_path) ? bi.update_order_path : [];
    var orgPath = Array.isArray(bi.origin_order_path) ? bi.origin_order_path : [];
    var destStationId = bi.station_id || bi.current_station_id ||
      (updPath.length ? updPath[updPath.length - 1].station_id : 0) ||
      (orgPath.length ? orgPath[orgPath.length - 1].station_id : 0);

    // 1. Tenta Collection Pool
    return api('/spx_delivery/admin/delivery/route/collection_pool/list/v2', {
      method: 'POST',
      body: {
        pageno: 1, count: 1, shipment_id_list: [clean],
        min_length: -1, max_length: -1, min_width: -1, max_width: -1,
        min_height: -1, max_height: -1, min_weight: -1, max_weight: -1,
        min_any_dimension: -1, max_any_dimension: -1
      }
    }).then(function (d) {
      var list = (d && d.list) || [];
      for (var i = 0; i < list.length; i++) {
        var c = sxPickCluster([list[i].cluster_name, list[i].cluster]);
        if (c) return c;
      }
      return '';
    }).catch(function () { return ''; }).then(function (found) {
      if (found) return found;
      // 2. Tenta Calculation Task (CT) por order_id (recupera cluster mesmo fora da Collection Pool)
      return api('/api/spx/lmroute/adminapi/calculation_task/list?order_id=' + encodeURIComponent(clean) + '&pageno=1&count=24')
        .then(function (ctData) {
          var ctList = (ctData && ctData.list) || [];
          for (var i = 0; i < ctList.length; i++) {
            var c = sxPickCluster([ctList[i].majority_cluster_name, ctList[i].cluster_name, ctList[i].cluster]);
            if (c) return c;
          }
          return '';
        }).catch(function () { return ''; });
    }).then(function (found) {
      if (found) return found;
      // 3. Tenta geofencing por poligono (station_cluster + buyer/recipient lat/lng)
      if (lat && lng && destStationId) {
        return sxGetStationClusters(destStationId).then(function (clusters) {
          return sxMatchClusterByGeo(lat, lng, clusters) || '';
        });
      }
      return '';
    }).then(function (found) {
      if (found) return found;
      // 4. Tenta Assignment Task Search (search_type: 3 cobre todo o historico)
      return api('/spx_delivery/admin/assignment/assignment_task/search/v2', {
        method: 'POST',
        body: { shipment_id: clean, pageno: 1, count: 5, search_type: 3 }
      }).then(function (atData) {
        var atList = (atData && atData.list) || [];
        for (var i = 0; i < atList.length; i++) {
          var c = sxPickCluster([atList[i].cluster, atList[i].cluster_name, atList[i].zone_name]);
          if (c) return c;
        }
        return '';
      }).catch(function () { return ''; });
    });
  }

  function openBr(id, onDone) {
    var clean = String(id || '').toUpperCase().trim();
    if (!clean) { if (onDone) onDone(); return; }
    var isSame = (S.mod === 'order' && S.brId === clean && !!S.brInfo);
    S.mod = 'order'; S.brId = clean; S.brIn = ''; S.er = '';
    if (!isSame) {
      S.brTab = 'flow'; S.brExp = {}; S.brAllExp = false; S.brRev = true; S.brPathOpen = false;
      S.brSens = {}; S.brSkuNames = {}; S.brCluster = ''; S.ld = true;
      if (S.brRecent.indexOf(clean) < 0) { S.brRecent.unshift(clean); if (S.brRecent.length > 8) S.brRecent.pop(); }
      draw({ nav: true });
    }

    var q = encodeURIComponent(clean);
    Promise.all([
      ensureCfg(),
      api('/api/fleet_order/order/detail/order_info?shipment_id=' + q),
      api('/api/fleet_order/order/detail/tracking_info?shipment_id=' + q),
      api('/api/fleet_order/order/detail/trade_info?shipment_id=' + q).catch(function () { return null; }),
      api('/api/in-station/admin/common_site/eha/order_info?shipment_id=' + q).catch(function () { return null; }),
      api('/api/fleet_order/order/detail/get_measurement_list?shipment_ids=' + q).catch(function () { return null; }),
      api('/api/sla/admin/order/detail?shipment_id=' + q).catch(function () { return null; }),
      api('/api/fleet_order/order/detail/service_point?shipment_id=' + q).catch(function () { return null; }),
      api('/api/fleet_order/order/detail/recipient_info?shipment_id=' + q + '&station_type=3').catch(function () { return null; }),
      api('/spx_delivery/admin/order_settings/epooh/validation_result?order_id=' + q).catch(function () { return null; })
    ]).then(function (a) {
      S.brInfo = a[1]; S.brTrack = a[2]; S.brTrade = a[3]; S.brEha = a[4]; S.brMeas = a[5]; S.brSla = a[6]; S.brSp = a[7]; S.brRec = a[8]; S.brEpooh = a[9];
      S.sync = nowS();

      // Resolve Cluster com a mesma cascata da extensao de volumosos
      resolveBrCluster(clean, S.brInfo, S.brTrade, S.brRec).then(function (cl) {
        if (cl && S.mod === 'order' && S.brId === clean) {
          S.brCluster = cl;
          draw({ silent: true });
        }
      });

      // Carrega automaticamente campos sensiveis permitidos (State, City, Neighborhood, SKU Name, Seller)
      var trd = S.brTrade || {};
      var allowed = (trd.sensitive_permission && trd.sensitive_permission.click_to_view_field_list) || [];
      var canView = function (f) { return !allowed.length || allowed.indexOf(f) >= 0; };
      var sensCalls = [];
      ['buyer_addr_state', 'buyer_addr_city', 'buyer_addr_district', 'buyer_addr_town', 'buyer_addr_zipcode', 'seller_name', 'shop_id', 'seller_addr_city', 'seller_addr_state'].forEach(function (fld) {
        if (canView(fld)) {
          sensCalls.push(
            api('/api/fleet_order/order/detail/show_sensitive_data?shipment_id=' + q + '&data_field=' + fld)
              .then(function (d) { if (d && d.data_detail) S.brSens[fld] = d.data_detail; })
              .catch(function () {})
          );
        }
      });
      ((trd.sku_list) || []).forEach(function (sk) {
        if (!sk.name && sk.id && canView('name')) {
          sensCalls.push(
            api('/api/fleet_order/order/detail/show_sensitive_data?shipment_id=' + q + '&data_field=name&id=' + encodeURIComponent(sk.id))
              .then(function (d) { if (d && d.data_detail) S.brSkuNames[sk.id] = d.data_detail; })
              .catch(function () {})
          );
        }
      });
      if (sensCalls.length) {
        Promise.all(sensCalls).then(function () { if (S.mod === 'order' && S.brId === clean) draw({ silent: true }); });
      }
    }).catch(function (e) {
      S.brInfo = null; S.brTrack = null; S.er = e.message;
    }).finally(function () {
      S.ld = false;
      draw({ silent: isSame });
      if (onDone) onDone();
    });
  }

  if (window.__sxScrollUnlock) { window.__sxScrollUnlock(); window.__sxScrollUnlock = null; }
  var prevHtmlOv = document.documentElement.style.overflow;
  var prevBodyOv = document.body.style.overflow;
  document.documentElement.style.overflow = 'hidden';
  document.body.style.overflow = 'hidden';
  window.__sxScrollUnlock = function () {
    document.documentElement.style.overflow = prevHtmlOv;
    document.body.style.overflow = prevBodyOv;
  };
  document.body.appendChild(root);
  if (window.__sxTm) { clearInterval(window.__sxTm); window.__sxTm = null; }
  if (window.__sxVisCleanup) { window.__sxVisCleanup(); window.__sxVisCleanup = null; }
  window.__sxTm = setInterval(auditPollTick, 10000);
  var onVis = function () { if (!document.hidden && S.mod === 'audit') auditPollTick(); };
  document.addEventListener('visibilitychange', onVis);
  window.__sxVisCleanup = function () { document.removeEventListener('visibilitychange', onVis); };
  draw({ nav: true });
  ensureUserStation();
})();
