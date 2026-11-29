// 김명관 / 60220889 — 등록된 관계로 구성하는 홈 주차 상황판. 실제 좌표를 추정하지 않는다.
async function initParkingHome(user) {
  const panel = $('#parkingPanel');
  let cases = [], mode = 'blocked', currentKey = '', selected = '', scene = null;
  let refreshVersion = 0, selectionVersion = 0, latestTarget = null, panelSignature = '';
  let focusedTargetKey = '';
  let activeCase = null, sceneCars = [], initialized = false, importStarted = false, dirty = false;
  const requestUI = ParkingRequestUI.create({ onChange: async () => { dirty = false; await refresh(); } });
  panel.addEventListener('input', () => { dirty = true; });
  $('#parkingStage').addEventListener('scene-unavailable', () => {
    $('#sceneLoading').hidden=false; $('#sceneLoading').textContent='차량 목록에서 주차 상태를 확인할 수 있어요';
    $('#parkingCarList').hidden=false; $('#toggleParkingList').setAttribute('aria-expanded','true');
  });
  $('#toggleParkingList').addEventListener('click', () => {
    const list = $('#parkingCarList'); list.hidden = !list.hidden;
    $('#toggleParkingList').setAttribute('aria-expanded', String(!list.hidden));
  });
  function title(item) { return item.mode === 'blocked' ? `내 차 ${item.own.plate} · 앞차 ${item.dp.vehicle.plate}` : `${item.own.plate} · ${item.targets.length}대 앞에 주차`; }
  function urgency(item) {
    return item.targets.some(t => (item.mode === 'parker' && t.moveRequests[0]?.status === 'PENDING') ||
      (item.mode === 'blocked' && t.moveRequests[0]?.status === 'PROPOSED')) ? 2 : isOverdue(item.dp) ? 1 : 0;
  }
  function current() { return cases.find(c => c.key === currentKey); }
  function carStatus(car, item) {
    if (car.target) {
      const latest = car.target.moveRequests[0];
      if (latest) return requestBadge(latest.status, item.mode === 'parker' ? 'PARKER' : 'BLOCKED_OWNER');
    }
    return isOverdue(item.dp) ? badge('예정 시각 지남', 'danger') : badge('이동 예정', 'primary');
  }
  function drawControls() {
    $('#parkingModes').replaceChildren(...[['blocked','내 차가 막혔어요'],['parker','내가 막았어요']].map(([key,label]) => {
      const count = cases.filter(c => c.mode === key).length;
      return h('button', { type:'button', class: mode === key ? 'active' : '', 'aria-pressed':String(mode === key), onclick:() => {
        mode = key; currentKey = cases.find(c => c.mode === mode)?.key ?? ''; dirty = false; render();
      } }, label, h('span', {}, String(count)));
    }));
    const available = cases.filter(c => c.mode === mode);
    const select = h('select', { class:'input', 'aria-label':'표시할 차량과 이중주차 선택', onchange:event => {
      currentKey = event.target.value; dirty = false; render();
    } }, available.map(c => h('option', {value:c.key}, title(c))));
    select.value = currentKey;
    $('#parkingCases').replaceChildren(...(available.length > 1 ? [select] : []));
  }
  function chooseCar(car, open = true) {
    ++selectionVersion; selected = car.key; latestTarget = null; dirty = false; panelSignature = '';
    if (car.kind === 'target') focusedTargetKey = car.key;
    scene?.setCars(visibleCars(), selected);
    document.querySelectorAll('[data-car-key]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.carKey === selected)));
    if (open && matchMedia('(max-width: 700px)').matches) {
      panel.classList.add('expanded'); $('#parkingPanelToggle')?.setAttribute('aria-expanded','true');
    }
    if (car.kind === 'parker-own') renderOwn(current());
    else if (car.kind === 'clear') renderEmpty();
    else loadTarget(car.targetId);
  }
  function shell(label, vehicle, item) {
    panel.setAttribute('aria-busy','false');
    const toggle = h('button', {id:'parkingPanelToggle', type:'button', class:'parking-panel-toggle', 'aria-expanded':String(panel.classList.contains('expanded')), onclick:() => {
      const expanded = panel.classList.toggle('expanded'); toggle.setAttribute('aria-expanded', String(expanded));
      toggle.textContent = expanded ? '접기' : '상세·시간 조율';
    } }, panel.classList.contains('expanded') ? '접기' : '상세·시간 조율');
    return h('div', {class:'parking-panel-summary'}, h('div', {class:'parking-panel-heading'},h('span', {class:'stat-label'},label),toggle),
      h('h3', {}, plate(vehicle.plate,'lg')),
      item ? h('div', {class:'parking-schedule'}, h('span', {},`${fmtWhen(item.dp.expectedMoveAt)} 이동 예정`),
        h('strong', {class:isOverdue(item.dp) ? 'overdue-note' : '', 'data-countdown':item.dp.expectedMoveAt},moveCountdown(item.dp.expectedMoveAt))) : null,
      item?.dp.locationMemo ? h('p', {class:'parking-location'},icon('pin',15),item.dp.locationMemo) : null);
  }
  function renderEmpty() {
    const noCars = !userVehicles.length;
    panel.replaceChildren(h('div', {class:'parking-panel-summary'}, icon(noCars ? 'car' : 'check',26),
      h('h3', {}, noCars ? '내 차량을 등록해 주세요' : '등록된 이중주차가 없어요'),
      h('a', {class:'btn secondary',href:noCars ? '/vehicles.html' : '/double-parking.html#form'},noCars ? '차량 등록' : '이중주차 알리기')));
    panel.setAttribute('aria-busy','false');
  }
  function renderOwn(item) {
    if (!item) return;
    const edit = h('button',{type:'button',class:'btn secondary',onclick:() => editOwn(item)},'시각·위치 수정');
    const done = h('button',{type:'button',class:'btn',onclick:async () => {
      if (!await confirmDialog({title:'차량을 옮기셨나요?',message:'막힌 차주에게 알리고 진행 중인 요청을 종료합니다.',confirmText:'이동 완료'})) return;
      const result = await withLoading(done, () => api(`/double-parkings/${item.dp.id}/complete`,{method:'POST'}));
      if (!result.ok) return toastError(result);
      toast('이동 완료로 처리했어요.'); dirty = false;
      await scene?.depart(`own:${item.own.id}`); await refresh(); checkNotifications();
    }},'이동 완료');
    panel.replaceChildren(shell('내가 이중주차한 차량',item.own,item),
      h('div',{class:'parking-panel-body'},h('p',{class:'parking-relation'},`내 차가 ${item.targets.length}대 앞에 주차 중이에요`),
        isOverdue(item.dp) ? h('p',{class:'overdue-note'},'예정 시각 지남 · 차량 이동을 확인해 주세요') : null,
        h('div',{class:'parking-own-actions'},edit,done),h('p',{class:'muted'},'막힌 차량을 선택하면 받은 요청을 확인할 수 있어요.')));
  }
  function editOwn(item) {
    dirty = true;
    const time = h('input',{id:'homeExpectedTime',class:'input',type:'datetime-local',required:true,value:isoToLocalInput(item.dp.expectedMoveAt)});
    const memo = h('input',{id:'homeLocation',class:'input',maxlength:100,value:item.dp.locationMemo ?? ''});
    const save = h('button',{class:'btn',type:'submit'},'수정 저장');
    const form = h('form',{class:'form'},h('div',{class:'field'},h('label',{for:'homeExpectedTime'},'이동 예정 시각'),time),
      timeChips(time,[{label:'30분 후',at:after(30)},{label:'1시간 후',at:after(60)},{label:'내일 07:00',at:tomorrowAt(7)}]),
      h('div',{class:'field'},h('label',{for:'homeLocation'},'위치 (선택)'),memo),h('div',{class:'actions'},
        h('button',{type:'button',class:'btn secondary',onclick:() => {dirty=false; renderOwn(current());}},'취소'),save));
    form.addEventListener('submit',async event => {
      event.preventDefault(); const body = {};
      if (time.value !== isoToLocalInput(item.dp.expectedMoveAt)) body.expectedMoveAt = localInputToIso(time.value);
      if (memo.value.trim() !== (item.dp.locationMemo ?? '')) body.locationMemo = memo.value.trim();
      if (!Object.keys(body).length) {dirty=false; renderOwn(current());return;}
      const r=await withLoading(save,()=>api(`/double-parkings/${item.dp.id}`,{method:'PATCH',body}));
      if (!r.ok) return formError(form,errorText(r));
      dirty=false; toast('수정했어요.'); await refresh(); checkNotifications();
    });
    panel.classList.add('expanded'); panel.replaceChildren(shell('내 이중주차 수정',item.own,item),h('div',{class:'parking-panel-body'},form));
  }
  async function loadTarget(id, silent = false) {
    const version = ++selectionVersion;
    if (!silent) {panel.setAttribute('aria-busy','true'); panel.replaceChildren(h('p',{class:'parking-panel-summary'},'차량 정보를 불러오는 중'));}
    const r = await api(`/targets/${encodeURIComponent(id)}`);
    if (version !== selectionVersion) return;
    panel.setAttribute('aria-busy','false');
    if (!r.ok) {panel.replaceChildren(emptyState('info','차량 정보를 불러오지 못했어요',errorText(r),h('button',{type:'button',class:'btn secondary',onclick:()=>loadTarget(id)},'다시 시도')));return;}
    latestTarget = r.data;
    if (dirty) { $('#parkingLive').textContent = '주차 상태가 갱신됐어요. 작성한 내용은 유지됩니다.'; return; }
    const t = r.data, last=t.moveRequests[0];
    const signature = JSON.stringify(t)+isOverdue(t.doubleParking)+(last ? new Date(last.proposedAt ?? last.desiredAt).getTime() <= Date.now() : false);
    if (silent && signature === panelSignature) return;
    panelSignature = signature;
    const item={dp:t.doubleParking};
    const own = t.viewerRole === 'PARKER';
    panel.replaceChildren(shell(own ? '내 차에 막힌 차량' : '내 차를 막고 있는 차량',own ? t.blockedVehicle : t.doubleParking.vehicle,item),
      h('div',{class:'parking-panel-body'},last ? requestBadge(last.status,t.viewerRole) : null,
        ...requestUI.actionView(t),h('a',{class:'text-link',href:`/move-request.html?targetId=${t.id}`},'전체 대화 보기')));
  }
  function visibleCars() {
    if (activeCase?.mode !== 'parker' || activeCase.targets.length < 2) return sceneCars;
    const target = sceneCars.find(c => c.key === focusedTargetKey && c.kind === 'target') ?? sceneCars.find(c => c.kind === 'target');
    return sceneCars.filter(c => c === target || c.kind === 'parker-own').map(c => ({...c,x:0}));
  }
  async function startScene() {
    if (importStarted) return; importStarted=true;
    try {
      const module = await import('/js/parking-scene.js');
      scene = module.createParkingScene($('#parkingStage'),$('#carLabels'),car=>chooseCar(car));
      scene.setCars(visibleCars(),selected); $('#sceneLoading').hidden=true;
    } catch (error) {
      console.warn('3D 대신 차량 목록을 표시합니다.',error);
      $('#sceneLoading').textContent='차량 목록에서 주차 상태를 확인할 수 있어요';
      $('#parkingStage').classList.add('unavailable'); $('#parkingCarList').hidden=false;
      $('#toggleParkingList').setAttribute('aria-expanded','true');
    }
  }
  function render() {
    ++selectionVersion; drawControls(); activeCase=current();
    panel.classList.remove('expanded'); panelSignature='';
    $('.parking-home').classList.toggle('is-empty', !activeCase);
    if (!activeCase) {
      sceneCars=userVehicles.slice(0,1).map(v=>({key:`own:${v.id}`,plate:v.plate,own:true,kind:'clear',x:0,z:0}));
      selected=sceneCars[0]?.key ?? ''; renderEmpty();
    } else {
      const c=activeCase, n=c.targets.length;
      sceneCars=c.targets.map((t,i)=>({key:`target:${t.id}`,targetId:t.id,target:t,plate:t.blockedVehicle.plate,
        own:c.mode==='blocked',kind:'target',x:(i-(n-1)/2)*3.2,z:-2,rotation:0}));
      sceneCars.push({key:`own:${c.dp.vehicle.id}`,plate:c.dp.vehicle.plate,own:c.mode==='parker',kind:c.mode==='parker' ? 'parker-own':'blocker',
        targetId:c.targets[0].id,target:c.targets[0],x:0,z:2.3,rotation:Math.PI/2});
      const defaultCar=c.mode==='parker' ? sceneCars.find(car=>car.target?.moveRequests[0]?.status==='PENDING') ?? sceneCars.at(-1) : sceneCars.at(-1);
      selected=defaultCar.key; focusedTargetKey=defaultCar.kind === 'target' ? defaultCar.key : sceneCars[0].key;
    }
    $('#parkingCarList').replaceChildren(...sceneCars.map(car=>h('button',{type:'button',class:'parking-car-row','data-car-key':car.key,'aria-pressed':String(selected===car.key),onclick:()=>chooseCar(car)},
      plate(car.plate,'sm'),h('span',{},car.own ? '내 차' : '상대 차량'),activeCase ? carStatus(car,activeCase) : null)));
    if (activeCase?.targets.length > 1) {$('#parkingCarList').hidden=false; $('#toggleParkingList').setAttribute('aria-expanded','true');}
    scene?.setCars(visibleCars(),selected); startScene();
    const chosen=sceneCars.find(c=>c.key===selected);
    if (activeCase && chosen) chooseCar(chosen,false);
  }
  let userVehicles=[];
  async function refresh() {
    const version=++refreshVersion;
    const responses=await Promise.all(['/double-parkings/blocked','/double-parkings/mine','/vehicles'].map(path=>api(path)));
    if (version!==refreshVersion) return;
    const failed=responses.find(r=>!r.ok);
    if (failed) {
      $('#parkingLive').textContent='주차 상태를 새로 불러오지 못했어요.';
      if (!initialized) {$('#sceneLoading').textContent='주차 상태를 불러오지 못했어요'; panel.setAttribute('aria-busy','false');panel.replaceChildren(emptyState('info','주차 상태를 불러오지 못했어요',errorText(failed),h('button',{type:'button',class:'btn secondary',onclick:refresh},'다시 시도')));}
      else toastError(failed);
      return;
    }
    userVehicles=responses[2].data;
    const next=[...responses[0].data.map(t=>({key:`blocked:${t.id}`,mode:'blocked',dp:t.doubleParking,own:t.blockedVehicle,targets:[t]})),
      ...responses[1].data.filter(d=>d.status==='ACTIVE').map(d=>({key:`parker:${d.id}`,mode:'parker',dp:d,own:d.vehicle,targets:d.targets}))];
    next.sort((a,b)=>urgency(b)-urgency(a));
    const structure=items=>JSON.stringify(items.map(c=>[c.key,c.targets.map(t=>t.id)]));
    const changed=structure(next)!==structure(cases); cases=next;
    if (!initialized) { mode=cases[0]?.mode ?? 'blocked';currentKey=cases[0]?.key ?? '';initialized=true;render(); }
    else if (changed || !current()) {
      if (!current()) currentKey=cases.find(c=>c.mode===mode)?.key ?? '';
      dirty=false;render();
    } else {
      drawControls(); activeCase=current();
      if (dirty) {$('#parkingLive').textContent='주차 상태가 갱신됐어요. 작성한 내용은 유지됩니다.';return;}
      const car=sceneCars.find(c=>c.key===selected);
      if (car?.kind==='parker-own') renderOwn(activeCase);
      else if (car?.targetId) await loadTarget(car.targetId,true);
      document.querySelectorAll('[data-countdown]').forEach(el=>el.textContent=moveCountdown(el.dataset.countdown));
    }
  }
  $('#refreshParking').addEventListener('click',()=>withLoading($('#refreshParking'),refresh));
  window.addEventListener('new-notification',refresh);
  window.addEventListener('parking-time-tick',refresh);
  window.addEventListener('pageshow',event=>{if(event.persisted)refresh();});
  await refresh();
}
