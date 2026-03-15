
function el(id){ return document.getElementById(id); }
function asArray(v){ return Array.isArray(v) ? v : []; }
function toNum(v){ const n = Number(v); return Number.isFinite(n) ? n : null; }

(function(){
  const data = typeof LEAGUE_DATA !== 'undefined' ? LEAGUE_DATA : null;
  if(!data){ document.body.innerHTML = '<main class="shell"><div class="panel" style="padding:24px">Dashboard data missing.</div></main>'; return; }

  const schedule = asArray(data.schedule).map(r => ({
    raceNumber: Number(r['Race #'] ?? r.raceNumber ?? 0),
    raceName: r['Race'] ?? r.raceName ?? '',
    date: r['Date'] ?? r.date ?? '',
    track: r['Track'] ?? r.track ?? '',
    tv: r['TV'] ?? r.tv ?? '',
    trackType: r['Track Type'] ?? r.trackType ?? ''
  }));
  const picks = asArray(data.picks).map(r => ({
    raceNumber: Number(r['Race #']),
    raceName: r['Race'],
    player: r['Player'],
    pick1: r['Pick 1'],
    pick2: r['Pick 2'],
    pick3: r['Pick 3'],
    weeklyTotal: toNum(r['Weekly Total']) || 0
  }));
  const results = asArray(data.results).map(r => ({
    raceNumber: Number(r['Race #']),
    raceName: r['Race'],
    finish: toNum(r['Finish']),
    carNumber: String(r['Car #'] ?? '').replace(/\.0$/,''),
    finishPts: toNum(r['Finish Pts']) || 0
  })).filter(r => r.finish && r.carNumber);
  const driverMap = data.drivers || {};
  const league = data.league || {};
  const featuredRaceNo = Number(data.featuredRaceNumber || 1);
  const featuredRace = schedule.find(r => r.raceNumber === featuredRaceNo) || schedule[0] || {};
  const players = asArray(league.players);
  const entryFee = Number(league.entryFee || 5);
  const countdownTarget = data.countdownTarget ? new Date(data.countdownTarget) : null;

  const pointsByRaceCar = {};
  results.forEach(r => { pointsByRaceCar[`${r.raceNumber}-${r.carNumber}`] = r.finishPts; });

  function raceScore(player, raceNo){
    const row = picks.find(p => p.player===player && p.raceNumber===raceNo);
    if(!row) return 0;
    return [row.pick1,row.pick2,row.pick3].reduce((sum, car) => sum + (pointsByRaceCar[`${raceNo}-${String(car).replace(/\.0$/,'')}`] || 0), 0);
  }

  const completedRaceNos = [...new Set(results.map(r => r.raceNumber))].sort((a,b)=>a-b);
  const standings = players.map(player => {
    const playerRows = picks.filter(p => p.player === player);
    let seasonPoints = 0, bestWeek = 0;
    playerRows.forEach(row => {
      const total = raceScore(player, row.raceNumber);
      seasonPoints += total;
      if(total > bestWeek) bestWeek = total;
    });
    return {player, seasonPoints, wins:0, bestWeek};
  });

  completedRaceNos.forEach(raceNo => {
    const scores = players.map(player => ({player, score: raceScore(player, raceNo)}));
    const top = Math.max(0, ...scores.map(s => s.score));
    scores.filter(s => s.score === top && top > 0).forEach(s => {
      const found = standings.find(x => x.player===s.player);
      if(found) found.wins += 1;
    });
  });
  standings.sort((a,b)=> b.seasonPoints - a.seasonPoints || b.wins - a.wins || a.player.localeCompare(b.player));

  el('featuredRaceName').textContent = featuredRace.raceName || 'Race Shed Fantasy';
  el('featuredMeta').textContent = [featuredRace.date, featuredRace.track, data.trackDetails?.broadcast].filter(Boolean).join(' • ');

  const featuredPicks = picks.filter(p => p.raceNumber===featuredRaceNo && [p.pick1,p.pick2,p.pick3].some(Boolean));
  const featuredPot = Number(data.featuredPot || featuredPicks.length * entryFee);

  el('heroPills').innerHTML = [
    `<span class="pill">$${entryFee} / race</span>`,
    `<span class="pill">${players.length} players in league</span>`,
    `<span class="pill">$${featuredPot} Vegas pot</span>`,
    `<span class="pill">${completedRaceNos.length} completed league races</span>`
  ].join('');
  el('picksSubmittedCount').textContent = `${featuredPicks.length} / ${players.length}`;

  function startCountdown(){
    if(!countdownTarget || isNaN(countdownTarget.getTime())){ el('countdownValue').textContent = '-'; return; }
    function tick(){
      const now = new Date();
      let diff = countdownTarget.getTime() - now.getTime();
      if(diff <= 0){ el('countdownValue').textContent = 'GREEN FLAG'; return; }
      const d = Math.floor(diff / 86400000); diff -= d*86400000;
      const h = Math.floor(diff / 3600000); diff -= h*3600000;
      const m = Math.floor(diff / 60000); diff -= m*60000;
      const s = Math.floor(diff / 1000);
      el('countdownValue').textContent = `${d}d ${h}h ${m}m ${s}s`;
    }
    tick();
    setInterval(tick, 1000);
  }
  startCountdown();

  const trackDetails = data.trackDetails || {};
  el('trackTitle').textContent = trackDetails.title || 'Track info';
  el('trackGrid').innerHTML = [
    ['Track', trackDetails.track],
    ['Location', trackDetails.location],
    ['Length', trackDetails.trackLength],
    ['Surface', trackDetails.surface],
    ['Banking', trackDetails.banking],
    ['Distance', trackDetails.distance],
    ['Broadcast', trackDetails.broadcast],
    ['Current race pot', `$${featuredPot}`]
  ].map(([label,value]) => `<div class="track-item"><div class="label">${label}</div><div class="value">${value || '-'}</div></div>`).join('');
  el('trackNote').textContent = trackDetails.note || '';

  const latestCompleted = Math.max(0, ...completedRaceNos);
  const latestWinningScore = latestCompleted ? Math.max(0, ...players.map(player => raceScore(player, latestCompleted))) : 0;

  el('statsGrid').innerHTML = [
    {label:'League leader', value: standings[0]?.player || '-'},
    {label:'Leader points', value: String(standings[0]?.seasonPoints || 0)},
    {label:'Vegas pot', value: `$${featuredPot}`},
    {label:'Latest winning score', value: latestCompleted ? String(latestWinningScore) : '-'}
  ].map(s => `<div class="panel stat"><div class="label">${s.label}</div><div class="value">${s.value}</div></div>`).join('');

  const picker = el('racePicker');
  schedule.forEach(r => {
    const opt = document.createElement('option');
    opt.value = r.raceNumber;
    opt.textContent = `${r.raceNumber}. ${r.raceName}`;
    if(r.raceNumber === featuredRaceNo) opt.selected = true;
    picker.appendChild(opt);
  });

  const colorMap = {
    "5":["#f6c544","#111"],"20":["#ffe16a","#111"],"23":["#58a8ff","#08111a"],"11":["#e10600","#fff"],
    "12":["#d9dde4","#08111a"],"9":["#25d75f","#08111a"],"24":["#ffd94a","#08111a"],"45":["#66e0d8","#08111a"],
    "17":["#2f8bff","#fff"],"19":["#f35b4f","#fff"],"22":["#ffec8a","#111"],"1":["#ff6b6b","#fff"]
  };
  function badge(car){
    if(!car) return '';
    const carStr = String(car).replace(/\.0$/,'');
    const name = driverMap[carStr] || 'Driver TBD';
    const colors = colorMap[carStr] || ['#dfe6f1','#08111a'];
    return `<span class="badge"><span class="num" style="background:${colors[0]};color:${colors[1]}">#${carStr}</span><span>${name}</span></span>`;
  }

  function renderRace(raceNo){
    const n = Number(raceNo);
    const raceRows = picks.filter(p => p.raceNumber === n && [p.pick1,p.pick2,p.pick3].some(Boolean));
    el('picksSummary').textContent = raceRows.length ? `${raceRows.length} players currently on the board for this race.` : 'No picks entered yet for this race.';
    el('picksBoard').innerHTML = raceRows.length ? `<table>
      <thead><tr><th>Player</th><th>Picks</th><th>Total</th></tr></thead>
      <tbody>
      ${raceRows.map(r => {
        const total = raceScore(r.player, n);
        return `<tr>
          <td class="player-cell">${r.player}</td>
          <td><div class="pick-badges">${badge(r.pick1)}${badge(r.pick2)}${badge(r.pick3)}</div></td>
          <td>${total || '-'}</td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>` : `<div class="empty">Awaiting picks.</div>`;

    const raceResults = results.filter(r => r.raceNumber === n).sort((a,b)=>a.finish-b.finish).slice(0,12);
    el('resultsTitle').textContent = raceResults.length ? `${raceResults[0].raceName} results` : 'Race results';
    el('raceResults').innerHTML = raceResults.length ? `<table>
      <thead><tr><th>Fin</th><th>Car</th><th>Driver</th><th>Pts</th></tr></thead>
      <tbody>${raceResults.map(r => `<tr><td>${r.finish}</td><td>#${r.carNumber}</td><td>${driverMap[r.carNumber] || '-'}</td><td>${r.finishPts}</td></tr>`).join('')}</tbody>
    </table>` : `<div class="empty">No race results loaded yet.</div>`;
  }
  picker.addEventListener('change', e => renderRace(e.target.value));
  renderRace(featuredRaceNo);

  el('standingsBoard').innerHTML = `<table>
    <thead><tr><th>Rank</th><th>Player</th><th>Season Pts</th><th>Wins</th><th>Best Week</th></tr></thead>
    <tbody>${standings.map((s,i)=> `<tr><td class="rank">${i+1}</td><td class="player-cell">${s.player}</td><td>${s.seasonPoints}</td><td>${s.wins}</td><td>${s.bestWeek}</td></tr>`).join('')}</tbody>
  </table>`;

  const latestDriverPts = [];
  if(latestCompleted){
    const seen = new Set();
    results.filter(r => r.raceNumber === latestCompleted).sort((a,b)=> a.finish - b.finish).forEach(r => {
      const key = r.carNumber;
      if(seen.has(key)) return;
      seen.add(key);
      latestDriverPts.push({car:r.carNumber, driver:driverMap[r.carNumber] || 'Driver TBD', pts:r.finishPts});
    });
  }
  el('latestScoring').innerHTML = latestDriverPts.length ? `<div class="latest-list">${
    latestDriverPts.slice(0,10).map(r => `<div class="latest-item">
      <div class="driver-title">#${r.car} ${r.driver}</div>
      <div class="pts">${r.pts} pts</div>
    </div>`).join('')
  }</div>` : `<div class="empty">Latest scoring will appear once race points are loaded.</div>`;

  if(latestCompleted){
    const podium = players.map(player => ({player, score: raceScore(player, latestCompleted)}))
      .sort((a,b)=> b.score - a.score || a.player.localeCompare(b.player))
      .slice(0,3);
    el('podiumBoard').innerHTML = `<div class="podium">${
      podium.map((p,i) => `<div class="podium-card ${i===0?'first':''}">
        <div class="spot">${['1st','2nd','3rd'][i]}</div>
        <div class="name">${p.player}</div>
        <div class="score">${p.score} pts</div>
      </div>`).join('')
    }</div>`;
  } else {
    el('podiumBoard').innerHTML = '';
  }

  el('scheduleBoard').innerHTML = `<div class="schedule-list">${
    schedule.map(r => {
      const cls = completedRaceNos.includes(r.raceNumber) ? 'completed' : 'pending';
      return `<div class="schedule-item ${cls}">
        <div class="schedule-num">${r.raceNumber}</div>
        <div>
          <div class="schedule-name">${r.raceName}</div>
          <div class="schedule-meta">${[r.date,r.track].filter(Boolean).join(' • ')}</div>
        </div>
        <div class="schedule-type">${r.trackType || '-'}</div>
      </div>`;
    }).join('')
  }</div>`;
})();
