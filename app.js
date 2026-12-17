const API='https://api.deadlock-api.com';
/* ---------- конфиг ---------- */
const CFG={
  CACHE_TTL_H:12,          // срок кеша данных, часов
  ORDER_MIN_MATCHES:20,    // мин. матчей для статистической раскачки
  COUNTER_MIN_SAMPLE:300,  // мин. матчей на один матчап
  COUNTER_MIN_LIST:10,     // сколько матчапов нужно для «полного» списка
  WR_ANIM_MS:2600,         // анимация счётчика винрейта
  RANK_ANIM_MS:2300,       // анимация счётчиков рангов
  RANK_STAGGER_MS:140,     // каскад между рангами
  BUILD_LIMIT:5,           // сколько EU-билдов показывать
};
const CACHE_V='cv5'; // единая версия формата кеша — бампать при изменении структуры
/* возвращаем оригинальные названия переименованным билдам */
const BUILD_NAME_OVERRIDES={
};
/* подмена билдов: настоящий контент по ID (авторы переименовывают/удаляют свои билды) */
const BUILD_ID_OVERRIDES={
  13:{ // Haze: настоящий 420 JAMSIDE MLG BLAZE IT DOUBLE QUICKSCOPE ANNIHIL
    remove:448516,
    add:{id:981475,name:'420 JAMSIDE MLG BLAZE IT DOUBLE QUICKSCOPE ANNIHIL'}
  }
};
/* точный порядок предметов как в редакторе игры (скрин пользователя) */
const BUILD_ORDER_OVERRIDES={
  '13_981475':{
    categories:[
      {name:'#Citadel_HeroBuilds_EarlyGame',items:['Extra Spirit','Rapid Rounds','Battle Vest',"Enchanter's Emblem",'Bullet Lifesteal','Swift Striker','Tesla Bullets']},
      {name:'shit',items:['Extra Regen']},
      {name:'#Citadel_HeroBuilds_MidGame',items:['Bullet Resist Shredder','Surge of Power','Burst Fire','Capacitor','Spirit Lifesteal','Spiritual Overflow','Extra Charge']},
      {name:'#Citadel_HeroBuilds_LateGame',items:['Rapid Recharge','Mercurial Magnum','Boundless Spirit','Echo Shard','Leech']},
      {name:'dasdasdasadadsdadadadadddddddddd',items:['Siphon Bullets','Unstoppable','Transcendent Cooldown','Silencer','Armor Piercer','Crippling Headshot','Ricochet']},
      {name:'4 liberal sissies',items:['Spirit Resilience','Escalating Resilience','Indomitable','Juggernaut','Spellbreaker','Plated Armor','Slowing Hex','Inhibitor']}
    ]
  }
};

async function loadHeroes(){
  const c=cacheGet('heroes');
  if(c)return c;
  const raw=await jget(API+'/v1/assets/heroes',null);
  if(!Array.isArray(raw)||!raw.length||!raw[0].images)throw new Error('API героев вернул неожиданный формат');
  const mapped=raw.filter(h=>h.player_selectable&&h.development_state==='release'&&!h.disabled)
    .map(h=>({id:h.id,name:h.name,role:h.description&&h.description.role||'',
      img:h.images&&(h.images.icon_hero_card_webp||h.images.icon_hero_card),
      bg:h.images&&(h.images.background_image_webp||h.images.background_image),
      small:h.images&&(h.images.icon_image_small_webp||h.images.icon_image_small),
      nameImg:h.images&&(h.images.name_image_webp||h.images.name_image),
      sigs:h.items?[h.items.signature1,h.items.signature2,h.items.signature3,h.items.signature4].filter(Boolean):[]}))
    .sort((a,b)=>a.name.localeCompare(b.name,'ru'));
  cacheSet('heroes',mapped);
  return mapped;
}

/* предметы: имена — английские, описания — русские (лёгкий кеш) */
async function loadItems(){
  const c=cacheGet('items_slim_v2');
  if(c){
    // восстановить карту класс → id из кеша
    ABILITY_BY_CLASS={};
    for(const id in c.abilities){const a=c.abilities[id];if(a.cls)ABILITY_BY_CLASS[a.cls]=+id}
    ITEMS=c.items;ABILITIES=c.abilities;
    ITEM_BY_NAME={};
    for(const id in ITEMS)ITEM_BY_NAME[ITEMS[id].name]=ITEMS[id];
    return c;
  }
  const [en,ru]=await Promise.all([
    fetch(API+'/v1/assets/items?language=english').then(r=>r.json()),
    fetch(API+'/v1/assets/items?language=russian').then(r=>r.json())
  ]);
  if(!Array.isArray(en)||!en.length||!Array.isArray(ru)||!ru.length)throw new Error('API предметов вернул неожиданный формат');
  ITEM_BY_NAME={};
  const ruMap=new Map(ru.map(x=>[x.id,x]));
  const out={items:{},abilities:{}};
  ABILITY_BY_CLASS={};PROPS={};
  for(const it of en){
    const ruIt=ruMap.get(it.id);
    const ruDesc=cleanDesc(ruIt&&ruIt.description&&(ruIt.description.desc||ruIt.description)||'');
    // словарь русских подписей свойств (для узлов улучшений) — из русской локализации
    const pr=(ruIt&&ruIt.properties)||{};
    for(const k in pr)if(pr[k]&&pr[k].label&&!PROPS[k])PROPS[k]={label:pr[k].label,postfix:pr[k].postfix||''};
    if(it.type==='ability'&&it.hero!=null){
      if(it.class_name)ABILITY_BY_CLASS[it.class_name]=it.id;
      out.abilities[it.id]={name:(ruIt&&ruIt.name)||it.name,img:it.image_webp||it.image,
        cls:it.class_name,
        desc:ruDesc||cleanDesc(it.description&&it.description.desc||''),
        cd:it.properties&&it.properties.AbilityCooldown?it.properties.AbilityCooldown.value:null,
        dur:it.properties&&it.properties.AbilityDuration?it.properties.AbilityDuration.value:null,
        upg:(it.upgrades||[]).map(u=>(u.property_upgrades||[]).map(p=>({n:p.name,b:p.bonus})))};
    }else if(it.type==='upgrade'){
      out.items[it.id]={id:it.id,name:it.name,img:it.shop_image_webp||it.shop_image||it.image_webp||it.image,
        slot:it.item_slot_type,tier:it.item_tier,cost:it.cost,
        desc:ruDesc||autoDesc(ruIt||it)};
      ITEM_BY_NAME[it.name]=out.items[it.id];
    }
  }
  cacheSet('items_slim_v2',out);
  return out;
}

/* подписи свойств улучшений: из API + запасной русский словарь (все ключи улучшений игры) */
let ABILITY_BY_CLASS={},PROPS={};
const FALLBACK_PROPS={AbilityCooldown:'Перезарядка',AbilityDuration:'Длительность',Cooldown:'Перезарядка',Duration:'Длительность',SlowPercent:'Замедление',SlowDuration:'Длительность замедления',StunDuration:'Длительность оглушения',WeaponDamageBonus:'Урон оружия',BonusHealth:'Здоровье',TechPower:'Мощь спирита',BulletArmorDamageReduction:'Сопротивление пулям',SpellArmorDamageReduction:'Сопротивление спириту',MoveSpeed:'Скорость передвижения',MoveSpeedPercent:'Скорость передвижения',MovementSpeedBonus:'Скорость передвижения',AbilityCharges:'Заряды',MaxCharges:'Максимум зарядов',Charges:'Заряды',DamageMax:'Максимальный урон',LifestealPercent:'Вампиризм %',ReverseLifeLeech:'Обратный вампиризм',ReverseLifeLeechDuration:'Длительность обратного вампиризма',StunsTargets:'Оглушает цель',SummonCasterHealthPct:'Здоровье призыва %',SummonDPS:'Урон призыва в секунду',IgnoreChannelSlow:'Игнорирует замедление при чтении',ShareDamagePercent:'Передача урона %',CenterDamage:'Урон в центре',WeaponRecoilReduction:'Снижение отдачи',MoveWhileShootingSpeedPenaltyReductionPercent:'Меньше замедления при стрельбе %',BonusCritDamagePercent:'Бонусный критический урон %',BarbedWireRadius:'Радиус «колючки»',BarbedWireDamagePerMeter:'Урон «колючки» за метр',SpeedOnLand:'Скорость после приземления',BulletResistReductionDuration:'Длительность снижения сопр. пулям',BuffBaseWeaponPct:'Бонус к базовому урону оружия %',RestoreHookCooldown:'Восстановление перезарядки крюка',BeamLifesteal:'Вампиризм луча',BeamLifestealNonHeroPercent:'Вампиризм луча (не герои) %',BulletAmp:'Усиление урона пуль',ExtraLargeClip:'Увеличенный магазин',PeakFireRateBonus:'Пиковая скорострельность',LingerDuration:'Длительность остаточного эффекта',ExplosiveDamage:'Взрывной урон',ReduceDebuffs:'Снижение дебаффов',ChargeReplenish:'Восполнение зарядов',ChargeDistance:'Дистанция рывка',TechShield:'Спирит-щит',PrepareTime:'Время подготовки',NoChannel:'Без чтения',SpiritResist:'Сопротивление спириту',AttackSpeedMult:'Множитель скорости атаки',CreateTurrets:'Создаёт турели',TurretLifeTime:'Время жизни турели',EnemyDashSlowPercent:'Замедление рывка врага %',BloodSpillDPSPercent:'Кровотечение (ДПС) %',SpreadAngleDegrees:'Угол разброса °',DeathTaxHeal:'Лечение за «налог смерти»',TechPowerAmpBonus:'Усиление мощности спирита',TechPowerAmpBonusDuration:'Длительность усиления спирита',TechPowerAmpBonusMaxStacks:'Макс. стеков усиления спирита',ConeRadius:'Радиус конуса',MultiChain:'Доп. цепные молнии',TechResistDebuff:'Дебафф сопротивления спириту',FixationStacks:'Стеки фиксации',BulletLifesteal:'Вампиризм пуль',DispelOnUse:'Снимает дебаффы при использовании',ProcDamageStackCount:'Стеков для срабатывания урона',RefreshOnKill:'Обновление при убийстве',LifeStealPercentOnHit:'Вампиризм с удара %',BeamSplitCount:'Число расщеплений луча',BonusSpiritPct:'Бонус спирита %',PauseStaminaRegen:'Пауза регена выносливости',PurgeOnCast:'Очищение при применении',RestoreStaminaOnUse:'Восстановление выносливости',StompBounceHeight:'Высота отскока',UninterruptibleByDamage:'Нельзя прервать уроном',DamageBonus:'Бонус урона',MakeInvisible:'Невидимость',PurgeOnActivate:'Очищение при активации',DamageAmplification:'Усиление урона',DamageAmpDuration:'Длительность усиления урона',DamageAmpBuildDuration:'Время набора усиления',RefundCooldowns:'Возврат перезарядок',WallRicochet:'Рикошет от стен',DisableHealing:'Блокирует лечение',TimeToEntangle:'Время оплетения',EntangleDuration:'Длительность оплетения',MaxBounces:'Максимум отскоков',PostCubeBuff:'Бафф после «куба»',PurgeDebuffs:'Снимает дебаффы',UseHeavyMelee:'Тяжёлая ближняя атака',SilenceDebuff:'Немота',UnstoppableCastDelay:'Неудержимость при касте',UnlimitedAmmo:'Бесконечные патроны',ImprovedJokerChance:'Шанс улучшенного «джокера»',AbilityUnitTargetLimit:'Лимит целей',Invulnerable:'Неуязвимость',CanGrappleAllyHeroes:'Может тащить союзников',BuffMeleeDamage:'Бафф урона в ближнем бою',AfterburnSpiritDamageReduction:'Снижение спирит-урона шлейфа',BoltRefundPerKill:'Возврат перезарядки за убийство',SpreadDistance:'Дистанция разброса',DamageShareRadius:'Радиус разделения урона',DamageSharePercentage:'% разделения урона',BounceCount:'Число отскоков',MinDps:'Минимальный ДПС',BonusTargets:'Доп. цели',BonusTargetsBarrierPercentage:'% барьера доп. целей',KnightCountInFirstWave:'Рыцарей в первой волне',LateCheckoutStun:'Оглушение «позднего выезда»',UnstoppableWhileHotelOccupied:'Неудержим, пока «отель занят»',LateCheckoutCooldown:'Перезарядка «позднего выезда»',GainSlamOnUse:'Даёт «слэм» при использовании',CountsAsLightMelee:'Считается лёгкой ближней атакой',CountsAsHeavyMelee:'Считается тяжёлой ближней атакой',AllStakesBlessed:'Все «колышки» благословлены',SilenceStamina:'Блок выносливости',NoStaminaRegenDuringSleep:'Нет регена выносливости во сне',UnstoppableWhileChanneling:'Неудержим при чтении',HelperCount:'Число помощников',BonusItemRangePercent:'Бонус дальности предметов %',RecastTime:'Время повторного применения',DashBuffDuration:'Длительность баффа рывка',SkullBuildUp:'Накопление черепа',ZombieMeleeBuildUp:'Накопление зомби-атаки',ZombieExplosionBuildUp:'Накопление взрыва зомби',StacksToProcSkull:'Стеков для черепа',RicochetCount:'Рикошетов',RicochetRange:'Дальность рикошета',KillCreditWindow:'Окно зачёта убийства',BonusFireRatePerStack:'Скорострельность за стек',PullDistance:'Дистанция притягивания',BrewEffectiveness:'Эффективность зелья',BonusTargetRadius:'Радиус доп. целей',RemoveDebuffs:'Снимает дебаффы',HeatDrainRate:'Скорость сброса нагрева',SelfDamageReductionOnPlayerHitPercent:'Снижение урона себе при попадании %',OverheatLockoutDurationReductionOnPlayerHitPercent:'Меньше блокировки перегрева %',BurstMarkStacks:'Стеков «взрывной метки»',HealAmpRegenPercent:'Усиление регена %',DispelDebuffs:'Снимает дебаффы',RatSwarmCols:'Колонок в рое крыс',RatSwarmRows:'Рядов в рое крыс',RatSwarmWidth:'Ширина роя крыс',SleepDuration:'Длительность сна',FireRate:'Скорострельность',DashDistance:'Дистанция рывка',InvisSprintSpeed:'Скорость бега в невидимости',BuffDuration:'Длительность баффа',SpiritDamage:'Урон спиритом',MaxStacks:'Максимум стеков',WeaponDamage:'Урон оружия',BulletEvasion:'Уклонение от пуль',DanceMovespeed:'Скорость в танце',BulletResistReduction:'Сопротивление пулям',SpiritLifesteal:'Вампиризм спиритом'};

let ITEMS=null, ABILITIES=null, HEROES=null, ITEM_BY_NAME={};
let currentHero=null, currentBuild=null;

function cacheGet(k){try{const v=JSON.parse(localStorage.getItem('hz1337:'+k+'_'+CACHE_V));if(v&&Date.now()-v.t<CFG.CACHE_TTL_H*3600000)return v.d}catch(e){}return null}
function cacheSet(k,d){try{localStorage.setItem('hz1337:'+k+'_'+CACHE_V,JSON.stringify({t:Date.now(),d}))}catch(e){}}
// подчищаем любые ключи не текущей версии кеша (кроме темы)
(function(){try{
  const suf='_'+CACHE_V;
  for(let i=localStorage.length-1;i>=0;i--){
    const k=localStorage.key(i);
    if(k&&k.startsWith('hz1337:')&&!k.endsWith(suf)&&!k.startsWith('hz1337:theme')&&!k.startsWith('hz1337:cursor_')&&!k.startsWith('hz1337:last_hero'))localStorage.removeItem(k);
  }
}catch(e){}})();

/* ---------- тема ---------- */
function applyTheme(t){
  document.documentElement.dataset.theme=t;
  const b=document.getElementById('themeBtn');
  if(b)b.textContent=t==='dark'?'☀️':'🌙';
  try{localStorage.setItem('hz1337:theme',t)}catch(e){}
}
(function(){
  let t=null;try{t=localStorage.getItem('hz1337:theme')}catch(e){}
  if(!t)t=(window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';
  applyTheme(t);
  document.getElementById('themeBtn').onclick=()=>applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');
})();

async function jget(url,cacheKey){
  const c=cacheKey&&cacheGet(cacheKey);
  if(c)return c;
  const r=await fetch(url);
  if(!r.ok)throw new Error(url+' → HTTP '+r.status);
  const d=await r.json();
  if(cacheKey)cacheSet(cacheKey,d);
  return d;
}

/* ---------- text cleanup: убрать svg-иконки из описаний ---------- */
function cleanDesc(html){
  if(!html)return '';
  let s=typeof html==='string'?html:(html.desc||'');
  s=s.replace(/<svg[\s\S]*?<\/svg>/gi,' ');
  s=s.replace(/<br\s*\/?>/gi,'\n').replace(/<\/(p|li|div)>/gi,'\n');
  s=s.replace(/<[^>]+>/g,'');
  s=s.replace(/\r/g,'').replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').replace(/\n /g,'\n').trim();
  return s;
}

const SLOT_RU={weapon:'Оружие',vitality:'Жизненная сила',spirit:'Дух'};

/* для статовых предметов без текста — собрать описание из статов */
function autoDesc(it){
  const loc=(it.tooltip_sections||[]).flatMap(s=>s.section_attributes||[]).map(a=>a.loc_string).filter(Boolean);
  if(loc.length){
    const s=cleanDesc(loc.join(' '));
    if(s)return s;
  }
  const skip=/cooldown|duration|castrange|targetlimit|castdelay|channeltime|postcast|charges|betweencharge|movespeed|resourcecost|abilityresource/i;
  const parts=Object.entries(it.properties||{})
    .filter(([k,p])=>p&&p.label&&p.value!=null&&String(p.value)!=='0'&&!skip.test(k))
    .map(([k,p])=>'+'+p.value+(p.postfix||'')+' '+p.label);
  return parts.join(', ')||'Статовый предмет: наведись, чтобы увидеть статы в игре.';
}

function tagFor(it){
  const slot=it&&it.item_slot_type;
  const tier=it&&it.item_tier?('Т'+it.item_tier):'';
  const cost=it&&it.cost?('$'+it.cost):'';
  return {slot:slot&&SLOT_RU[slot]?SLOT_RU[slot]:null, tier, cost};
}

/* ---------- загрузка справочников ---------- */
async function init(){
  HEROES=await loadHeroes();
  const slim=await loadItems();
  ITEMS=slim.items; ABILITIES=slim.abilities;
  renderStrip();
  const byHash=hashHero();
  let last=0;try{last=+localStorage.getItem('hz1337:last_hero')||0}catch(e){}
  const first=HEROES.find(h=>h.id===byHash)||HEROES.find(h=>h.id===last)||HEROES[0];
  // мгновенно центрируем выбранного героя без анимации
  const chip0=document.querySelector(`.hero-chip[data-id="${first.id}"]`);
  if(chip0){
    const strip0=document.getElementById('strip');
    if(axisV(strip0))strip0.scrollTop=centerScrollFor(strip0,chip0);
    else strip0.scrollLeft=centerScrollFor(strip0,chip0);
  }
  selectHero(first.id,{});
}

/* ---------- Apple-style слайдер ---------- */
function axisV(strip){return getComputedStyle(strip).flexDirection.startsWith('column')}
function centerScrollFor(strip,el){
  if(axisV(strip))return el.offsetTop+el.offsetHeight/2-strip.clientHeight/2;
  return el.offsetLeft+el.offsetWidth/2-strip.clientWidth/2;
}
/* перетаскивание мышью с инерцией (на тач — нативный скролл) */
function makeDragScroller(strip){
  let down=false,xy=0,startS=0,vel=0,lastX=0,lastT=0,moved=false;
  strip.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='mouse')return;
    down=false; // решение ниже — только после проверки оси
    const v=axisV(strip);
    down=true;moved=false;
    xy=v?e.clientY:e.clientX;
    startS=v?strip.scrollTop:strip.scrollLeft;
    lastX=xy;lastT=performance.now();vel=0;
    strip.classList.add('dragging');
  });
  window.addEventListener('pointermove',e=>{
    if(!down)return;
    const v=axisV(strip);
    const cur=v?e.clientY:e.clientX;
    const d=cur-xy;
    if(Math.abs(d)>4)moved=true;
    if(v)strip.scrollTop=startS-d;else strip.scrollLeft=startS-d;
    const now=performance.now(),dt=now-lastT;
    if(dt>0)vel=(cur-lastX)/dt;
    lastX=cur;lastT=now;
  });
  window.addEventListener('pointerup',()=>{
    if(!down)return;
    down=false;
    // инерция затухает сама, без прищёлкивания — прокрутка не меняет героя
    let velv=-vel*16;
    if(Math.abs(velv)>3){
      (function fling(){
        velv*=0.94;
        if(Math.abs(velv)<1.2)return;
        if(axisV(strip))strip.scrollTop+=velv;else strip.scrollLeft+=velv;
        requestAnimationFrame(fling);
      })();
    }
  });
  strip.addEventListener('click',e=>{
    if(moved){e.stopPropagation();e.preventDefault();moved=false}
  },true);
  strip.addEventListener('scrollend',()=>strip.classList.remove('dragging'));
}
/* горизонтальный скроллер для таблеток билдов:
   колесо мыши листает вбок (страница вверх-вниз при этом не едет),
   тачпад — 1:1, мышь — перетаскивание с инерцией, палец — нативный скролл */
function makeHScroller(el,wrap){
  let pos=0,target=0,raf=0,last=0;
  let down=false,moved=false,startX=0,startPos=0,vel=0,lx=0,lt=0;
  const max=()=>Math.max(0,el.scrollWidth-el.clientWidth);
  const clamp=v=>Math.max(0,Math.min(max(),v));
  const sync=()=>{pos=target=el.scrollLeft};
  function fades(){
    const m=max(),x=el.scrollLeft;
    wrap.classList.toggle('fl',x>2);
    wrap.classList.toggle('fr',x<m-2);
  }
  function tick(t){
    const dt=last?Math.min(64,t-last):16.7;last=t;
    pos+=(target-pos)*(1-Math.pow(1-0.17,dt/16.7)); // плавное «доезжание», не зависит от частоты кадров
    if(Math.abs(target-pos)<0.4){pos=target;el.scrollLeft=pos;fades();raf=0;return}
    el.scrollLeft=pos;fades();
    raf=requestAnimationFrame(tick);
  }
  const start=()=>{if(!raf){last=0;raf=requestAnimationFrame(tick)}};
  const stop=()=>{cancelAnimationFrame(raf);raf=0};

  el.addEventListener('wheel',e=>{
    if(max()<=0)return; // всё помещается — колесо листает страницу как обычно
    e.preventDefault();
    const unit=e.deltaMode===1?32:e.deltaMode===2?el.clientWidth:1;
    if(Math.abs(e.deltaX)>Math.abs(e.deltaY)){ // горизонтальный свайп тачпадом — один в один
      stop();el.scrollLeft+=e.deltaX*unit;sync();fades();return;
    }
    if(!raf)sync();
    target=clamp(target+e.deltaY*unit);
    start();
  },{passive:false});

  el.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='mouse'||e.button!==0)return;
    down=true;moved=false;stop();sync();
    startX=lx=e.clientX;startPos=pos;lt=performance.now();vel=0;
  });
  window.addEventListener('pointermove',e=>{
    if(!down)return;
    const dx=e.clientX-startX;
    if(!moved&&Math.abs(dx)>4){moved=true;el.classList.add('dragging')}
    if(!moved)return;
    pos=target=clamp(startPos-dx);el.scrollLeft=pos;fades();
    const now=performance.now(),dt=now-lt;
    if(dt>0)vel=0.8*((e.clientX-lx)/dt)+0.2*vel;
    lx=e.clientX;lt=now;
  });
  window.addEventListener('pointerup',()=>{
    if(!down)return;
    down=false;el.classList.remove('dragging');
    if(moved&&performance.now()-lt<80){target=clamp(pos-vel*260);start()} // бросок с инерцией
  });
  // после перетаскивания не засчитываем клик по таблетке
  el.addEventListener('click',e=>{if(moved){e.stopPropagation();e.preventDefault();moved=false}},true);
  el.addEventListener('scroll',()=>{if(!raf&&!down)sync();fades()},{passive:true});
  new ResizeObserver(fades).observe(el);

  return {
    fades,
    reset(){stop();el.scrollLeft=0;sync();fades()},
    scrollToEl(b){
      if(max()<=0)return;
      if(!raf)sync();
      target=clamp(b.offsetLeft+b.offsetWidth/2-el.clientWidth/2);
      start();
    }
  };
}
const bScroller=makeHScroller(document.getElementById('bswitch'),document.querySelector('.bswitch-wrap'));

/* выбор героя — только клик по карточке или стрелкам; прокрутка не меняет героя */
function centerChipSmooth(chip){
  const strip=document.getElementById('strip');
  strip.scrollTo({left:centerScrollFor(strip,chip),top:centerScrollForV(strip,chip),behavior:'smooth'});
}
function centerScrollForV(strip,el){
  return el.offsetTop+el.offsetHeight/2-strip.clientHeight/2;
}
function stepHero(dir){
  const strip=document.getElementById('strip');
  const chips=[...strip.querySelectorAll('.hero-chip')];
  const idx=chips.findIndex(c=>+c.dataset.id===currentHero);
  const next=chips[Math.min(chips.length-1,Math.max(0,idx+dir))];
  if(next)selectHero(+next.dataset.id,{scroll:true});
}

/* ---------- карусель героев ---------- */
function renderStrip(){
  const strip=document.getElementById('strip');
  strip.innerHTML='';
  for(const h of HEROES){
    const el=document.createElement('div');
    el.className='hero-chip';el.dataset.id=h.id;
    el.innerHTML=`<div class="chipimg"><img class="cbg" loading="lazy" draggable="false" src="${h.card||h.small}" alt=""><img class="cface" loading="lazy" draggable="false" src="${h.small}" alt=""></div><div class="n">${h.name}</div>`;
    el.tabIndex=0;el.setAttribute('role','button');el.setAttribute('aria-label','Выбрать героя: '+h.name);
    el.addEventListener('click',()=>selectHero(h.id,{scroll:true}));
    el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectHero(h.id,{scroll:true})}});
    strip.appendChild(el);
  }
  makeDragScroller(strip);
  document.getElementById('stripL').onclick=()=>stepHero(-1);
  document.getElementById('stripR').onclick=()=>stepHero(1);
  // стрелки смотрят по направлению ленты: ↑↓ вертикально, ←→ горизонтально
  function syncArrowDirs(){
    const vert=axisV(strip);
    document.getElementById('stripL').textContent=vert?'↑':'←';
    document.getElementById('stripR').textContent=vert?'↓':'→';
  }
  // прятать стрелки на краях ленты: в начале нет ↑, в конце нет ↓
  function updateArrows(){
    const v=axisV(strip);
    const max=v?strip.scrollHeight-strip.clientHeight:strip.scrollWidth-strip.clientWidth;
    const pos=v?strip.scrollTop:strip.scrollLeft;
    const l=document.getElementById('stripL'),r=document.getElementById('stripR');
    if(l){l.style.opacity=pos<=2?'0':'1';l.style.pointerEvents=pos<=2?'none':'auto'}
    if(r){r.style.opacity=pos>=max-2?'0':'1';r.style.pointerEvents=pos>=max-2?'none':'auto'}
  }
  syncArrowDirs();
  updateArrows();
  strip.addEventListener('scroll',()=>{requestAnimationFrame(updateArrows)},{passive:true});
  window.addEventListener('resize',()=>{clearTimeout(window.__arT);window.__arT=setTimeout(()=>{syncArrowDirs();updateArrows()},150)});
  sweepLoaded();
}
function hashHero(){const m=location.hash.match(/hero=(\d+)/);return m?+m[1]:null}

/* ---------- поиск по героям ---------- */
function filterHeroes(q){
  q=q.trim().toLowerCase();
  let first=null,vis=0;
  document.querySelectorAll('.hero-chip').forEach(c=>{
    const h=HEROES.find(x=>x.id==c.dataset.id);
    const show=!q||h.name.toLowerCase().includes(q);
    c.style.display=show?'':'none';
    if(show){if(!first)first=h;vis++}
  });
  const no=document.getElementById('noRes');
  if(no)no.style.display=vis?'none':'flex';
  return first;
}

/* ---------- выбор героя ---------- */
async function selectHero(id,opts){
  if(currentHero===id)return;
  currentHero=id;
  try{localStorage.setItem('hz1337:last_hero',String(id))}catch(e){}
  history.replaceState(null,'','#hero='+id);
  document.querySelectorAll('.hero-chip').forEach(c=>c.classList.toggle('active',+c.dataset.id===id));
  const chip=document.querySelector(`.hero-chip[data-id="${id}"]`);
  if(chip&&opts&&opts.scroll)centerChipSmooth(chip);

  const h=HEROES.find(x=>x.id===id);
  document.getElementById('heroCardBg').src=h.img||'';
  // стилизованное название из игры (SVG); при отсутствии — текст
  const nImg=document.getElementById('heroNameImg');
  const nTxt=document.getElementById('heroName');
  nTxt.textContent=h.name;
  if(h.nameImg){nImg.src=h.nameImg;nImg.alt=h.name;nImg.style.display='block';nTxt.style.display='none'}
  else{nImg.style.display='none';nTxt.style.display='block'}
  document.getElementById('heroImg').src=h.bg||h.img||'';
  document.getElementById('heroImg').style.objectPosition=h.bg?'center 30%':'center 12%';
  document.getElementById('heroFigure').src=h.img||'';
  document.getElementById('heroFigure').style.opacity=(h.img||h.bg)?'':'0';
  setHeroPageBg(h.bg||h.img);
  popIn(document.getElementById('heroCard'),0);
  // слайд-анимация слоёв карточки при смене героя
  const hc=document.getElementById('heroCard');
  hc.classList.remove('slide-in');void hc.offsetWidth;hc.classList.add('slide-in');
  // мини-шапка
  document.getElementById('mhImg').src=h.small||'';
  document.getElementById('mhName').textContent=h.name;
  document.getElementById('mhWr').style.display='none';
  document.getElementById('heroRole').textContent=h.role;

  const skillRow=document.getElementById('skillRow');
  skillRow.innerHTML='<span class="skel skel-skill"></span>'.repeat(8);
  const listLoading=document.getElementById('listLoading');
  const itemList=document.getElementById('itemList');
  itemList.innerHTML='<div class="skel skel-row"></div>'.repeat(6);
  listLoading.style.display='none';
  const rankRow0=document.getElementById('rankRow');
  if(rankRow0&&!rankRow0.children.length)rankRow0.innerHTML='<span class="skel skel-chip"></span>'.repeat(6);
  document.getElementById('buildName').textContent='Билд';
  document.getElementById('buildMeta').textContent='';
  document.getElementById('bswitch').innerHTML='';
  bScroller.reset();
  document.getElementById('copyIdBtn').textContent='Скопировать ID билда';
  clearTimeout(swapTimer);swapTimer=null;pending=null;
  clearTimeout(aim.timer);aim.hover=null;selRow=null;
  document.getElementById('dContent').classList.remove('swap');
  document.getElementById('dImg').style.visibility='hidden';
  document.getElementById('dName').textContent='Наведись на предмет';
  document.getElementById('dSub').innerHTML='';
  document.getElementById('dTxt').textContent='Здесь появится описание предмета из игры.';
  txtFades();
  document.getElementById('counterCard').style.display='none';
  document.getElementById('abilCard').style.display='none';
  document.getElementById('rankCard').style.display='none';
  document.getElementById('heroWr').style.display='none';
  hideTip();

  const [builds,order,counters]=await Promise.allSettled([loadBuilds(id),loadOrder(id),loadCounters(id)]);
  if(order.status==='fulfilled')renderOrderStats(order.value);
  else{skillRow.innerHTML='<span style="color:var(--muted);font-size:13px">Нет данных о порядке прокачки</span>'}
  if(counters.status==='fulfilled')renderCounters(counters.value);
  renderAbilities(id);
  renderHeroRanks(id);
  if(builds.status==='fulfilled'&&builds.value.length){
    heroBuilds=builds.value;
    renderBuildSwitcher();
    renderBuild(heroBuilds[0]);
  }
  else{
    listLoading.style.display='block';
    listLoading.innerHTML='<span class="err">Не удалось загрузить билд.</span><br><button class="cta ghost retry-btn" id="retryBuild">Повторить</button>';
    document.getElementById('retryBuild').onclick=()=>{currentHero=null;selectHero(id,{scroll:false})};
  }
}

/* имя категории как в игре: #Citadel_HeroBuilds_MidGame → Mid Game */
function catDisplayName(n){
  let s=String(n).replace(/^#Citadel_HeroBuilds_/i,'');
  return s.replace(/([a-z\d])([A-Z])/g,'$1 $2');
}

/* ---------- популярные билды (Европа: топ-игроки) ---------- */
let heroBuilds=[];
const euBuildCache={};
async function loadBuilds(heroId){
  if(euBuildCache[heroId])return euBuildCache[heroId];
  let result=null;
  try{
    // топ-игроки Европы на этом герое
    const lb=await jget(`${API}/v1/leaderboard/Europe/${heroId}`,null);
    if(!lb||!Array.isArray(lb.entries))throw new Error('лидерборд Европы недоступен');
    const ids=(lb.entries||[]).flatMap(e=>e.possible_account_ids||[]).slice(0,60);
    if(ids.length){
      // какие билды они чаще всего используют
      const st=await jget(`${API}/v1/analytics/hero-build-stats/${heroId}?account_ids=${ids.join(',')}&bucket=no_bucket&min_matches=3`,null);
      const agg=new Map();
      for(const x of st){
        const a=agg.get(x.hero_build_id)||{m:0,w:0};
        a.m+=x.matches;a.w+=x.wins;
        agg.set(x.hero_build_id,a);
      }
      const top=[...agg.entries()].map(([bid,a])=>({bid,m:a.m,wr:a.w/Math.max(1,a.m),score:a.m*(a.w/Math.max(1,a.m))}))
        .sort((a,b)=>b.score-a.score).slice(0,CFG.BUILD_LIMIT);
      if(top.length){
        const loaded=await Promise.all(top.map(t=>
          fetch(`${API}/v1/builds/${heroId}/${t.bid}`)
            .then(r=>r.json())
            .then(d=>d&&d.hero_build?{hero_build:d.hero_build,num_favorites:d.num_favorites,eu:{m:t.m,wr:Math.round(100*t.wr)}}:null)
            .catch(()=>null)
        ));
        const valid=loaded.filter(Boolean);
        // + самый залайканый билд сообщества (если не в списке)
        const fav=await jget(`${API}/v1/builds?hero_id=${heroId}&sort_by=favorites&sort_direction=desc&only_latest=true&limit=1`,null);
        if(fav[0]&&!valid.some(x=>x.hero_build.hero_build_id===fav[0].hero_build.hero_build_id)){
          valid.push({hero_build:fav[0].hero_build,num_favorites:fav[0].num_favorites,community:true});
        }
        if(valid.length)result=valid;
      }
    }
  }catch(e){console.warn('EU билды не загрузились, фолбэк:',e)}
  if(!result){
    // фолбэк: самые залайканые билды
    const r=await jget(`${API}/v1/builds?hero_id=${heroId}&sort_by=favorites&sort_direction=desc&only_latest=true&limit=20`,null);
    const ok=r.filter(b=>/[A-Za-z]{3}/.test(b.hero_build.name)&&/[A-Za-z]/.test(b.hero_build.description||''));
    result=(ok.length?ok:r).slice(0,6);
  }
  result.forEach(x=>{const o=BUILD_NAME_OVERRIDES[x.hero_build.hero_build_id];if(o)x.hero_build.name=o});
  // подмена: настоящий контент вместо переименованных/удалённых билдов
  const ov=BUILD_ID_OVERRIDES[heroId];
  if(ov){
    result=result.filter(x=>x.hero_build.hero_build_id!==ov.remove);
    if(!result.some(x=>x.hero_build.hero_build_id===ov.add.id)){
      const d=await jget(`${API}/v1/builds/${heroId}/${ov.add.id}`,null);
      if(d&&d.hero_build){d.hero_build.name=ov.add.name;result.push({hero_build:d.hero_build,num_favorites:d.num_favorites,community:true})}
    }
  }
  euBuildCache[heroId]=result;
  // дубли имён не показываем
  const seen=new Set();
  result=result.filter(x=>{const n=(x.hero_build.name||'').toLowerCase().trim();if(seen.has(n))return false;seen.add(n);return true});
  return result;
}
function renderBuildSwitcher(){
  const sw=document.getElementById('bswitch');
  sw.innerHTML='<span class="bthumb" id="bthumb"></span>';
  heroBuilds.forEach(b=>{
    const btn=document.createElement('button');
    btn.type='button';
    btn.textContent=b.hero_build.name.trim();
    btn.title=b.hero_build.name;
    btn.addEventListener('click',()=>{if(currentBuild!==b)renderBuild(b)});
    sw.appendChild(btn);
  });
  bScroller.reset();
}
/* «таблетка» активного билда переезжает к нужной кнопке */
function moveThumb(btn,instant){
  const th=document.getElementById('bthumb');
  if(!th||!btn)return;
  const jump=instant||!th.classList.contains('on');
  if(jump)th.style.transition='none';
  th.style.width=btn.offsetWidth+'px';
  th.style.height=btn.offsetHeight+'px';
  th.style.transform=`translate(${btn.offsetLeft}px,${btn.offsetTop}px)`;
  th.classList.add('on');
  if(jump){void th.offsetWidth;th.style.transition=''}
}
function activeBuildBtn(){return document.querySelector('#bswitch button.active')}
function markBuild(data){
  const btns=[...document.querySelectorAll('#bswitch button')];
  btns.forEach((btn,i)=>btn.classList.toggle('active',heroBuilds[i]===data));
  const act=activeBuildBtn();
  moveThumb(act);
  if(act)bScroller.scrollToEl(act);
}
function renderBuild(data){
  let costSum=0;
  if(!data){document.getElementById('listLoading').innerHTML='<span class="err">Билд не найден.</span>';return}
  currentBuild=data;
  markBuild(data);
  const b=data.hero_build;
  document.getElementById('buildName').textContent=b.name.length>60?b.name.slice(0,60)+'…':b.name;
  const up=new Date((b.last_updated_timestamp||0)*1000);
  const fav=data.num_favorites?(' · ❤ '+data.num_favorites):'';
  const eu=data.eu?` · Европа: ${data.eu.m} матчей у топ-игроков, винрейт ${data.eu.wr}%`:'';
  document.getElementById('copyIdBtn').textContent='Скопировать ID билда: '+b.hero_build_id;
  document.getElementById('copyIdBtn').onclick=()=>{
    navigator.clipboard.writeText(String(b.hero_build_id)).then(()=>{
      const btn=document.getElementById('copyIdBtn');const t=btn.textContent;
      btn.textContent='ID скопирован ✓';setTimeout(()=>btn.textContent=t,1200);
    });
  };
  document.getElementById('listLoading').style.display='none';

  // раскачка скиллов из этого билда (перекрывает статистическую)
  const cc=b.details&&b.details.ability_order&&b.details.ability_order.currency_changes;
  if(Array.isArray(cc)&&cc.length){
    renderOrder(cc.map(s=>s.ability_id),'из билда · '+cc.length+' шагов прокачки');
  }

  const list=document.getElementById('itemList');
  list.innerHTML='';
  clearTimeout(aim.timer);aim.hover=null;selRow=null;
  const names=[];
  // точный порядок из BUILD_ORDER_OVERRIDES (как в редакторе игры), иначе — категории из API
  const ovOrder=BUILD_ORDER_OVERRIDES[b.hero_id+'_'+b.hero_build_id];
  const cats=ovOrder
    ? ovOrder.categories.map(c=>({name:c.name,mods:c.items.map(n2=>{const o=ITEM_BY_NAME[n2];return o?{ability_id:o.id}:null}).filter(Boolean)}))
    : (b.details&&b.details.mod_categories||[]);
  let n=0; // номер строки для анимации «лесенкой»
  const stag=el=>el.style.setProperty('--i',Math.min(n++,16));
  for(const c of cats){
    const ids=(c.mods||[]).map(m=>m.ability_id);
    const resolved=ids.map(id=>ITEMS[id]).filter(Boolean);
    if(!resolved.length)continue;
    resolved.forEach(it=>{names.push(it.name);costSum+=(it.cost||0)});
    const g=document.createElement('div');
    g.className='igroup';
    g.innerHTML=`<div class="cat">${escapeHtml(catDisplayName(c.name))}</div>`;
    stag(g.firstChild);
    for(const it of resolved){
      const row=document.createElement('div');
      row.className='item';
      stag(row);
      row.innerHTML=`<span class="bar ${it.slot||'other'}"></span>
        <img loading="lazy" src="${it.img}" alt="">
        <div class="in"><div class="n">${escapeHtml(it.name)}</div>
        <div class="p">${it.cost?'$'+it.cost:''}</div></div>`;
      row._it=it;
      row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('aria-label','Предмет: '+it.name);
      row.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();row.click()}});
      row.addEventListener('mouseenter',()=>aimEnter(row));
      row.addEventListener('mouseleave',()=>aimLeave(row));
      row.addEventListener('click',()=>{clearTimeout(aim.timer);selectItem(row)});
      g.appendChild(row);
    }
    list.appendChild(g);
  }
  document.getElementById('copyBtn').onclick=()=>{
    navigator.clipboard.writeText(names.join('\n')).then(()=>{
      const btn=document.getElementById('copyBtn');const t=btn.textContent;
      btn.textContent='Скопировано ✓';setTimeout(()=>btn.textContent=t,1200);
    });
  };
  // сразу показать первый предмет
  const first=list.querySelector('.item');
  if(first)selectItem(first);
  // мета после подсчёта суммы предметов
  const sum=costSum?(' · сумма билда $'+costSum.toLocaleString('ru-RU')):'';
  document.getElementById('buildMeta').innerHTML=
    'из игры · обновлён '+up.toLocaleDateString('ru-RU')+fav+sum+eu+
    ' · <a href="'+API+'/v1/builds/'+b.hero_id+'/'+b.hero_build_id+'" target="_blank" rel="noopener" style="color:inherit">JSON</a>';
  sweepLoaded();
}

/* ---------- выбор предмета наведением: «menu aim», как в меню Apple ----------
   Если курсор быстро идёт вверх к панели описания, предметы по пути не выбираются.
   Предмет выбирается, когда курсор на нём остановился или движется не к панели. */
const AIM_DELAY=260, AIM_TOL=80;
const aim={locs:[],timer:0,hover:null,lastDelayLoc:null};
let selRow=null,lastScrollT=0;
document.addEventListener('mousemove',e=>{
  aim.locs.push({x:e.clientX,y:e.clientY,t:performance.now()});
  if(aim.locs.length>12)aim.locs.shift();
},{passive:true});
// откуда курсор шёл: точка примерно 50 мс назад (направление без дрожания)
function aimPrev(){
  const L=aim.locs,now=performance.now();
  for(let i=L.length-2;i>=0;i--)if(now-L[i].t>=50)return L[i];
  return L[0];
}

function inTri(p,a,b,c){
  const s=(p1,p2,p3)=>(p1.x-p3.x)*(p2.y-p3.y)-(p2.x-p3.x)*(p1.y-p3.y);
  const d1=s(p,a,b),d2=s(p,b,c),d3=s(p,c,a);
  return !((d1<0||d2<0||d3<0)&&(d1>0||d2>0||d3>0));
}
function aimDelay(){
  const loc=aim.locs[aim.locs.length-1],prev=aimPrev();
  if(!loc||!prev||loc===prev)return 0;
  if(performance.now()-loc.t>90)return 0;                   // курсор уже стоит — выбираем
  const box=document.getElementById('descBox').getBoundingClientRect();
  if(box.bottom<0||box.top>innerHeight)return 0;            // панели не видно — целиться некуда
  const L=aim.lastDelayLoc;
  if(L&&L.x===loc.x&&L.y===loc.y)return 0;                  // курсор остановился — выбираем
  if(loc.y>=prev.y)return 0;                                 // идём не вверх
  // направление движения попадает в треугольник «откуда шли → нижние углы панели»?
  if(!inTri(loc,prev,{x:box.left-AIM_TOL,y:box.bottom},{x:box.right+AIM_TOL,y:box.bottom}))return 0;
  aim.lastDelayLoc=loc;
  return AIM_DELAY;
}
function aimEnter(row){
  aim.hover=row;
  clearTimeout(aim.timer);
  const attempt=()=>{
    if(aim.hover!==row)return;
    // страница прокручивается под неподвижным курсором — ждём, пока остановится
    if(performance.now()-lastScrollT<140){aim.timer=setTimeout(attempt,140);return}
    const d=aimDelay();
    if(d)aim.timer=setTimeout(attempt,d);
    else selectItem(row);
  };
  attempt();
}
function aimLeave(row){if(aim.hover===row)aim.hover=null}

function moveSel(row,instant){
  const list=document.getElementById('itemList');
  let hl=list.querySelector('.isel');
  if(!hl){hl=document.createElement('div');hl.className='isel';list.prepend(hl)}
  const jump=instant||!hl.classList.contains('on');
  if(jump)hl.style.transition='none';
  hl.style.height=row.offsetHeight+'px';
  hl.style.transform=`translateY(${row.offsetTop}px)`;
  hl.classList.add('on');
  if(jump){void hl.offsetWidth;hl.style.transition=''}
}
function selectItem(row){
  if(selRow===row)return;
  if(selRow)selRow.classList.remove('sel');
  selRow=row;row.classList.add('sel');
  moveSel(row);
  showItem(row._it);
}

/* ---------- панель описания ---------- */
let swapTimer=null,pending=null;
function descHtml(s){
  return s.split(/\n{2,}/).map(p=>'<p>'+escapeHtml(p.trim()).replace(/\n/g,'<br>')+'</p>').join('');
}
// затемнения сверху/снизу появляются, только если в ту сторону есть ещё текст
function txtFades(){
  const t=document.getElementById('dTxt');
  const room=t.scrollHeight-t.clientHeight;
  const over=room>2;
  t.classList.toggle('scrollable',over);
  t.classList.toggle('ft',over&&t.scrollTop>2);
  t.classList.toggle('fb',over&&t.scrollTop<room-2);
}
function applyItem(it){
  const t=tagFor(it);
  document.getElementById('dImg').src=it.img||'';
  document.getElementById('dImg').style.visibility='visible';
  document.getElementById('dName').textContent=it.name;
  document.getElementById('dSub').innerHTML=
    (t.slot?`<span class="tag ${it.slot}">${t.slot}</span>`:'')+
    (t.tier?`<span class="tag t">${t.tier}</span>`:'')+
    (t.cost?`<span>${t.cost}</span>`:'');
  const txt=document.getElementById('dTxt');
  txt.innerHTML=descHtml(it.desc||'Описание недоступно.');
  txt.scrollTop=0;
  txtFades();
}
function showItem(it){
  pending=it; // применится самый свежий предмет
  if(swapTimer)return;
  const box=document.getElementById('dContent');
  const wasVisible=!box.classList.contains('swap');
  if(wasVisible)box.classList.add('swap');
  swapTimer=setTimeout(()=>{
    swapTimer=null;
    const it2=pending;pending=null;
    if(it2)applyItem(it2);
    box.classList.remove('swap');
  },wasVisible?140:0);
}
document.getElementById('dTxt').addEventListener('scroll',txtFades,{passive:true});

/* на ПК панель описания прилипает к верху экрана — тень, когда она «висит» над списком */
addEventListener('scroll',()=>{
  lastScrollT=performance.now();
  const box=document.getElementById('descBox');
  box.classList.toggle('stuck',innerWidth>900&&box.getBoundingClientRect().top<=12.5);
},{passive:true});
addEventListener('resize',()=>{
  moveThumb(activeBuildBtn(),true);bScroller.fades();
  if(selRow)moveSel(selRow,true);
  txtFades();
});

/* ---------- порядок прокачки скиллов ---------- */
const orderCache={};
async function loadOrder(heroId){
  if(orderCache[heroId])return orderCache[heroId];
  for(const t of TIERS){
    const r=await jget(`${API}/v1/analytics/ability-order-stats?hero_id=${heroId}&min_matches=${CFG.ORDER_MIN_MATCHES}`+(t.b?'&min_average_badge='+t.b:''),null);
    if(Array.isArray(r)&&r.length){
      r.sort((a,b)=>b.matches-a.matches);
      const top=r[0];
      top.label=t.b===100?'по статистике матчей Eternus':(t.b?'по статистике близких к Eternus рангов':'по статистике всех рангов');
      orderCache[heroId]=top;
      return top;
    }
  }
  throw new Error('no order');
}
/* ряд иконок прокачки: ids — последовательность скиллов */
function renderOrder(ids,meta){
  const row=document.getElementById('skillRow');
  row.innerHTML='';
  document.getElementById('orderMeta').textContent=meta||'';
  ids.forEach((id,i)=>{
    const ab=ABILITIES[id];
    if(!ab)return;
    const el=document.createElement('div');
    el.className='skill';
    el.innerHTML=`<span class="step">${i+1}</span><img loading="lazy" src="${ab.img}" alt="${escapeHtml(ab.name)}" title="${escapeHtml(ab.name)}"><div class="cap">${escapeHtml(ab.name)}</div>`;
    el.addEventListener('mouseenter',e=>showTip(ab,e));
    el.addEventListener('mousemove',moveTip);
    el.addEventListener('mouseleave',hideTip);
    row.appendChild(el);
  });
  sweepLoaded();
  popIn(row.parentElement,0);
}
function renderOrderStats(top){
  const wr=Math.round(100*top.wins/Math.max(1,top.wins+top.losses));
  renderOrder(top.abilities,`полная раскачка ${top.label} · винрейт ${wr}%`);
}

/* ---------- контрпики: уровни выборки от Eternus вниз ---------- */
const ETERNUS_BADGE=100;
const TIERS=[
  {b:100,label:'матчи ранга Eternus'},
  {b:90,label:'матчи ранга Eternus и близких'},
  {b:80,label:'матчи высоких рангов'},
  {b:null,label:'матчи всех рангов'}
];
const counterCache={};
async function loadCounters(heroId){
  if(counterCache[heroId])return counterCache[heroId];
  let best=null;
  for(const t of TIERS){
    const r=await jget(`${API}/v1/analytics/hero-counter-stats?hero_id=${heroId}`+(t.b?'&min_average_badge='+t.b:''),null);
    if(!Array.isArray(r)||!r.length)continue;
    const agg=new Map();
    for(const x of r){
      if(x.hero_id!==heroId)continue; // API возвращает все пары — берём матчи этого героя
      const a=agg.get(x.enemy_hero_id)||{wins:0,m:0};
      a.wins+=x.wins;a.m+=x.matches_played;
      agg.set(x.enemy_hero_id,a);
    }
    const list=[...agg.entries()]
      .map(([id,a])=>({id,wr:a.wins/Math.max(1,a.m),m:a.m}))
      .filter(x=>x.m>=CFG.COUNTER_MIN_SAMPLE&&HEROES.some(h=>h.id===x.id));
    list.sort((a,b)=>a.wr-b.wr);
    if(list.length>=CFG.COUNTER_MIN_LIST){
      counterCache[heroId]={hard:list.slice(0,5),easy:list.slice(-5).reverse(),label:t.label};
      return counterCache[heroId];
    }
    if(!best&&list.length){best={hard:list.slice(0,5),easy:list.slice(-5).reverse(),label:t.label+' (мало данных)'}}
  }
  if(best){counterCache[heroId]=best;return best}
  throw new Error('no data');
}
/* ---------- винрейт героя по рангам ---------- */
const rankRowsCache={};
const REDUCED_MOTION=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function fmtMatches(m){
  if(m>=1000000)return (m/1000000).toFixed(1)+'M';
  if(m>=1000)return (m/1000).toFixed(1)+'k';
  return String(m);
}
async function loadRankRows(){
  if(rankRowsCache.rows)return rankRowsCache.rows;
  const ranks=await jget(API+'/v1/assets/ranks','ranks_v1');
  const tasks=ranks.map(rk=>{
    const min=rk.tier*9, max=rk.tier===0?0:rk.tier*9+8;
    return fetch(`${API}/v1/analytics/hero-stats?min_average_badge=${min}&max_average_badge=${max}&bucket=no_bucket&min_hero_matches=5`)
      .then(r=>r.json())
      .then(rows=>({rk,rows:Array.isArray(rows)?rows:[]}))
      .catch(()=>({rk,rows:[]}));
  });
  const rows=await Promise.all(tasks);
  rankRowsCache.rows=rows;
  return rows;
}
function renderHeroRanks(heroId){
  loadRankRows().then(data=>{
    const row=document.getElementById('rankRow');
    row.innerHTML='';
    let any=false,totalM=0,totalW=0;
    let idx=0;
    for(const {rk,rows} of data){
      const s=(rows||[]).find(x=>x.hero_id===heroId);
      if(!s||!s.matches)continue;
      any=true;totalM+=s.matches;totalW+=s.wins;
      const wr=Math.round(100*s.wins/s.matches);
      const el=document.createElement('div');
      el.className='rchip';
      const cls=wr>50?'good':(wr<50?'bad':'mid');
      const im=rk.images||{};
      const img=im.small_webp||im.small||im.large_webp||im.large||im.chalk_webp||im.chalk;
      el.title=rk.name+': '+s.matches.toLocaleString('ru-RU')+' матчей';
      el.innerHTML=`${img?`<img loading="lazy" src="${img}" alt="">`:''}
        <div><div class="rn">${escapeHtml(rk.name)}</div><div class="rwr ${cls}"><span class="rv">${wr}</span>% · ${fmtMatches(s.matches)}</div><div class="rbar ${cls}"><i></i></div></div>`;
      row.appendChild(el);
      // бар винрейта: растёт с 50%-отметкой
      const barEl=el.querySelector('.rbar i');
      setTimeout(()=>{barEl.style.width=wr+'%'},120+idx*90);
      // счётчик как у основного винрейта — с каскадной задержкой по рангам
      const rvEl=el.querySelector('.rv');
      const from=Math.max(0,wr-14), t0=performance.now()+idx*CFG.RANK_STAGGER_MS, dur=CFG.RANK_ANIM_MS;
      (function tick(now){
        const p=Math.min(1,Math.max(0,(now-t0)/dur)), e=1-Math.pow(1-p,3);
        rvEl.textContent=Math.round(from+(wr-from)*e);
        if(p<1)requestAnimationFrame(tick);
      })(performance.now());
      idx++;
    }
    document.getElementById('rankCard').style.display=any?'block':'none';
    if(any)popIn(document.getElementById('rankCard'),60);
    const hw=document.getElementById('heroWr');
    const hp=document.getElementById('heroPick');
    if(any&&totalM>0){
      const ovr=Math.round(100*totalW/totalM);
      hw.className='hwr '+(ovr>50?'good':(ovr<50?'bad':'mid'));
      hw.style.display='inline-block';
      // счётчик: цифры накручиваются до значения (если система не просит меньше анимаций)
      const label='Винрейт ';
      const suffix='% · '+fmtMatches(totalM)+' матчей';
      if(REDUCED_MOTION){hw.textContent=label+ovr+suffix}
      else{
        const from=Math.max(0,ovr-16), t0=performance.now(), dur=CFG.WR_ANIM_MS;
        (function tick(now){
          const p=Math.min(1,(now-t0)/dur), e=1-Math.pow(1-p,3);
          hw.textContent=label+Math.round(from+(ovr-from)*e)+suffix;
          if(p<1)requestAnimationFrame(tick);
        })(t0);
      }
      // пикрейт героя: доля матчей, где герой был выбран (все ранги)
      let allPicks=0;
      for(const {rows} of data){if(!rows)continue;for(const x of rows)allPicks+=(x.matches||0)}
      const pickRate=totalM/Math.max(1,allPicks/12)*100;
      hp.className='hwr mid';
      hp.style.display='inline-block';
      if(REDUCED_MOTION){hp.textContent='Пикрейт '+pickRate.toFixed(1)+'%'}
      else{
        const pfrom=Math.max(0,pickRate-2.5), pt0=performance.now(), pdur=CFG.WR_ANIM_MS;
        (function ptick(now){
          const p=Math.min(1,(now-pt0)/pdur), e=1-Math.pow(1-p,3);
          hp.textContent='Пикрейт '+(pfrom+(pickRate-pfrom)*e).toFixed(1)+'%';
          if(p<1)requestAnimationFrame(ptick);
        })(pt0);
      }
    }
    sweepLoaded();
  }).catch(()=>{});
}

function renderAbilities(heroId){
  const card=document.getElementById('abilCard');
  const grid=document.getElementById('abilGrid');
  const h=HEROES.find(x=>x.id===heroId);
  grid.innerHTML='';
  const sigs=(h&&h.sigs)||[];
  let any=false;
  sigs.forEach(cls=>{
    const aid=ABILITY_BY_CLASS[cls];
    const ab=aid?ABILITIES[aid]:null;
    if(!ab)return;
    any=true;
    const st=[];
    if(ab.cd&&ab.cd!=='0')st.push('Перезарядка '+ab.cd+' с');
    if(ab.dur&&ab.dur!=='0')st.push('Длительность '+ab.dur+' с');
    const ups=(ab.upg||[]).map((u,i)=>{
      const txt=(u||[]).map(p=>{
        const pr=PROPS[p.n]||{};
        const lbl=pr.label||FALLBACK_PROPS[p.n]||p.n;
        return lbl+' '+(p.b>0?'+':'')+p.b+(pr.postfix||'');
      }).join(', ');
      return '<div class="au">Улучшение '+(i+1)+': '+escapeHtml(txt)+'</div>';
    }).join('');
    const el=document.createElement('div');
    el.className='abil';
    el.innerHTML='<div class="ahead"><img loading="lazy" src="'+ab.img+'" alt="">'+
      '<div><div class="an">'+escapeHtml(ab.name)+'</div><div class="as">'+(st.join(' · ')||'пассивная способность')+'</div></div></div>'+
      (ab.desc?'<div class="ad">'+escapeHtml(ab.desc)+'</div>':'')+
      (ups?'<div class="aup">'+ups+'</div>':'');
    grid.appendChild(el);
  });
  card.style.display=any?'block':'none';
  if(any)popIn(card,120);
  sweepLoaded();
}

function counterChip(x,cls){
  const h=HEROES.find(h=>h.id===x.id);
  if(!h)return null;
  const el=document.createElement('div');
  el.className='cchip '+cls;
  el.title='Открыть билд: '+h.name;
  el.innerHTML=`<img loading="lazy" src="${h.card||h.small}" alt=""><div><div class="n">${escapeHtml(h.name)}</div><div class="wr">винрейт ${Math.round(x.wr*100)}% · ${x.m>=1000?((x.m/1000).toFixed(1)+'k'):x.m} матчей</div></div>`;
  el.tabIndex=0;el.setAttribute('role','button');
  el.setAttribute('aria-label','Матчап: '+h.name+', '+Math.round(x.wr*100)+'%');
  el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click()}});
  el.onclick=()=>selectHero(x.id,{scroll:true});
  return el;
}
function renderCounters(data){
  const {hard,easy}=data;
  const card=document.getElementById('counterCard');
  const hardRow=document.getElementById('hardRow');
  const easyRow=document.getElementById('easyRow');
  hardRow.innerHTML='';easyRow.innerHTML='';
  let any=false;
  hard.forEach(x=>{const c=counterChip(x,'bad');if(c){hardRow.appendChild(c);any=true}});
  easy.forEach(x=>{const c=counterChip(x,'good');if(c)easyRow.appendChild(c)});
  document.getElementById('counterMeta').textContent=(data.label||'')+' · клик откроет героя';
  card.style.display=any?'block':'none';
  if(any)popIn(card,0);
  sweepLoaded();
}

/* ---------- плавающий тултип ---------- */
const tipEl=document.getElementById('tip');
const isTouchDev=window.matchMedia&&matchMedia('(hover: none)').matches;
let tipAuto=null;
function showTip(ab,e){
  const st=[];
  if(ab.cd&&ab.cd!=='0')st.push({l:'Перезарядка',v:ab.cd+' с',p:Math.min(100,ab.cd/60*100),c:''});
  if(ab.dur&&ab.dur!=='0')st.push({l:'Длительность',v:ab.dur+' с',p:Math.min(100,ab.dur/15*100),c:'dur'});
  tipEl.innerHTML=`<div class="tn"><img src="${ab.img}" alt="">${escapeHtml(ab.name)}</div>`+
    (ab.desc?`<div class="td">${escapeHtml(ab.desc)}</div>`:'')+
    (st.length?`<div class="tstats">${st.map(s=>`<div class="tstat ${s.c}"><span>${escapeHtml(s.l)} · ${escapeHtml(s.v)}</span><i style="width:${s.p.toFixed(0)}%"></i></div>`).join('')}</div>`:'');
  tipEl.style.display='block';
  moveTip(e);
  clearTimeout(tipAuto);
  if(isTouchDev)tipAuto=setTimeout(hideTip,4000); // на тач нет mouseleave — прячем сами
}
function moveTip(e){
  const r=tipEl.getBoundingClientRect();
  let x=e.clientX+14,y=e.clientY+16;
  if(x+r.width>innerWidth-8)x=e.clientX-r.width-14;
  if(y+r.height>innerHeight-8)y=e.clientY-r.height-16;
  tipEl.style.left=Math.max(8,x)+'px';
  tipEl.style.top=Math.max(8,y)+'px';
}
function hideTip(){if(tipEl)tipEl.style.display='none';clearTimeout(tipAuto)}
// на тач: тап мимо скилла закрывает тултип
document.addEventListener('touchstart',e=>{if(!e.target.closest('.skill'))hideTip()},{passive:true});

/* фон страницы — размытый арт героя */
function setHeroPageBg(url){
  const layer=document.getElementById('pageBg');
  const img=document.getElementById('pageBgImg');
  if(!layer||!img)return;
  if(!url){layer.classList.remove('on');return}
  layer.classList.remove('on');
  const tmp=new Image();
  tmp.onload=()=>{img.src=url;layer.classList.add('on')};
  tmp.src=url;
}

/* параллакс: персонаж и фон плавно следуют за курсором (rAF-лерп, без рывков) */
(function(){
  const card=document.getElementById('heroCard');
  const fig=document.getElementById('heroFigure');
  const bg=document.getElementById('heroImg');
  let tx=0,ty=0,cx=0,cy=0,running=false;
  function frame(){
    cx+=(tx-cx)*0.06;
    cy+=(ty-cy)*0.06;
    fig.style.transform=`translate3d(${(cx*10).toFixed(2)}px,${(cy*6).toFixed(2)}px,0)`;
    bg.style.transform=`scale(1.12) translate3d(${(cx*-6).toFixed(2)}px,${(cy*-4).toFixed(2)}px,0)`;
    if(Math.abs(cx-tx)>0.002||Math.abs(cy-ty)>0.002){
      requestAnimationFrame(frame);
    }else{
      cx=tx;cy=ty;running=false;
    }
  }
  function kick(){if(!running){running=true;requestAnimationFrame(frame)}}
  card.addEventListener('mousemove',e=>{
    const r=card.getBoundingClientRect();
    tx=((e.clientX-r.left)/r.width)*2-1;
    ty=((e.clientY-r.top)/r.height)*2-1;
    kick();
  });
  card.addEventListener('mouseleave',()=>{tx=0;ty=0;kick()});
})();

function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}

/* плавное каскадное появление блока */
function popIn(el,delay){
  if(!el)return;
  el.classList.remove('pop-in');void el.offsetWidth;
  el.style.animationDelay=(delay||0)+'ms';
  el.classList.add('pop-in');
}

/* плавное появление всех картинок */
function sweepLoaded(){document.querySelectorAll('img').forEach(im=>{if(im.complete)im.classList.add('ld')})}
document.addEventListener('load',e=>{if(e.target.tagName==='IMG')e.target.classList.add('ld')},true);

document.getElementById('heroFilter').addEventListener('input',e=>filterHeroes(e.target.value));
document.getElementById('heroFilter').addEventListener('keydown',e=>{
  if(e.key==='Enter'){const f=filterHeroes(e.target.value);if(f)selectHero(f.id,{scroll:true});e.target.blur()}
});

function showFatal(msg){
  const el=document.getElementById('listLoading');
  el.innerHTML='<span class="err">'+escapeHtml(msg)+'</span><br><button class="cta ghost retry-btn" style="margin-top:12px" onclick="location.reload()">Обновить страницу</button>';
  el.style.display='block';
}
init().catch(e=>showFatal('Не удалось загрузить данные: '+e.message));

/* ---------- курсор: старый кинжал Cultist Sacrifice, повёрнут на 180° ---------- */
(function(){
  const SRC=56,OUT=60,HOTX=12,HOTY=12,KEY='cursor_v4';
  function applyCursor(dataUrl){
    const st=document.createElement('style');
    st.id='daggerCursor';
    st.textContent='html{cursor:url("'+dataUrl+'") '+HOTX+' '+HOTY+',auto}button,a,.hero-chip,.item,.cchip{cursor:url("'+dataUrl+'") '+HOTX+' '+HOTY+',pointer}';
    document.head.appendChild(st);
  }
  let cached=null;try{cached=localStorage.getItem('hz1337:'+KEY)}catch(e){}
  if(cached){applyCursor(cached);return}
  const img=new Image();
  img.onload=()=>{
    try{
      const cv=document.createElement('canvas');cv.width=SRC;cv.height=SRC;
      const ctx=cv.getContext('2d');
      ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
      ctx.drawImage(img,0,0,SRC,SRC);
      const d=ctx.getImageData(0,0,SRC,SRC),px=d.data;
      // цвет фона плитки — усредняем углы
      const corners=[0,(SRC-1)*4,((SRC-1)*SRC)*4,(SRC*SRC-1)*4];
      let br=0,bgc=0,bb=0;corners.forEach(o=>{br+=px[o];bgc+=px[o+1];bb+=px[o+2]});br/=4;bgc/=4;bb/=4;
      const TOL=48;
      for(let i=0;i<px.length;i+=4){
        const r0=px[i],g0=px[i+1],b0=px[i+2];
        const dist=Math.hypot(r0-br,g0-bgc,b0-bb);
        // резкий край (короткая растушёвка) — чётче контур
        let a=dist<TOL?0:dist<TOL+16?(dist-TOL)/16*255:255;
        // красные капли — убрать
        if(r0>110&&r0>g0+45&&r0>b0+45)a=0;
        px[i+3]=Math.min(px[i+3],a);
      }
      ctx.putImageData(d,0,0);
      // поворот на 135° (вверх-влево, как обычный курсор) на большем холсте — без обрезки
      const cv2=document.createElement('canvas');cv2.width=OUT;cv2.height=OUT;
      const c2=cv2.getContext('2d');
      c2.imageSmoothingEnabled=true;c2.imageSmoothingQuality='high';
      c2.translate(OUT/2,OUT/2);c2.rotate(Math.PI*0.75);c2.drawImage(cv,-SRC/2,-SRC/2);
      const url=cv2.toDataURL('image/png');
      try{localStorage.setItem('hz1337:'+KEY,url)}catch(e){}
      applyCursor(url);
    }catch(e){console.warn('курсор не собрался:',e)}
  };
  img.onerror=()=>{}; // тихо оставляем прежний курсор
  img.src='dagger.png';
})();

/* ---------- мини-шапка при скролле ---------- */
(function(){
  const mh=document.getElementById('miniHead');
  const card=document.getElementById('heroCard');
  const obs=new IntersectionObserver(es=>{
    es.forEach(x=>mh.classList.toggle('show',!x.isIntersecting&&x.boundingClientRect.top<0));
  },{threshold:0});
  obs.observe(card);
  document.getElementById('toTop').onclick=()=>window.scrollTo({top:0,behavior:'smooth'});
})();

/* ---------- карточка билда для шаринга (canvas → PNG) ---------- */
(function(){
  const btn=document.getElementById('shareBtn');
  const loadImg=src=>new Promise(res=>{
    const i=new Image();i.crossOrigin='anonymous';
    i.onload=()=>res(i);i.onerror=()=>res(null);i.src=src;
  });
  btn.addEventListener('click',async()=>{
    if(!currentBuild)return;
    const old=btn.textContent;
    btn.textContent='Рисую…';
    try{
      const b=currentBuild.hero_build;
      const h=HEROES.find(x=>x.id===b.hero_id);
      const W=1200,H=675;
      const cv=document.createElement('canvas');cv.width=W;cv.height=H;
      const ctx=cv.getContext('2d');
      ctx.fillStyle='#0d1117';ctx.fillRect(0,0,W,H);
      // фоновый арт + портрет справа
      const cardArt=await loadImg(h.img||'');
      if(cardArt){
        const ph=H,pw=ph*cardArt.width/cardArt.height;
        ctx.drawImage(cardArt,W-pw,0,pw,H);
        const g=ctx.createLinearGradient(W-pw,0,W-pw*0.62,0);
        g.addColorStop(0,'rgba(13,17,23,0)');g.addColorStop(1,'rgba(13,17,23,1)');
        ctx.fillStyle=g;ctx.fillRect(W-pw,0,pw*0.62,H);
      }
      const bg=await loadImg(h.bg||'');
      if(bg){ctx.globalAlpha=0.22;ctx.drawImage(bg,0,0,W,H);ctx.globalAlpha=1}
      const g2=ctx.createLinearGradient(0,0,W*0.62,0);
      g2.addColorStop(0,'rgba(13,17,23,.94)');g2.addColorStop(1,'rgba(13,17,23,0)');
      ctx.fillStyle=g2;ctx.fillRect(0,0,W*0.62,H);
      // заголовок
      ctx.fillStyle='#e6edf3';
      ctx.font='600 62px Oswald, sans-serif';
      ctx.fillText(h.name.toUpperCase(),48,118);
      ctx.font='400 24px Oswald, sans-serif';
      ctx.fillStyle='#8b949e';
      ctx.fillText(h.role||'',48,158);
      // винрейт
      const wr=document.getElementById('heroWr').textContent;
      ctx.font='600 30px Oswald, sans-serif';
      ctx.fillStyle='#3fb950';
      ctx.fillText(wr,48,214);
      // билд
      ctx.font='500 20px Oswald, sans-serif';
      ctx.fillStyle='#6b7683';
      ctx.fillText('БИЛД: '+b.name.slice(0,48),48,262);
      // предметы
      const rows=[...document.querySelectorAll('.item')].slice(0,9);
      let y=322;
      for(const row of rows){
        const src=row.querySelector('img').src;
        const im=await loadImg(src);
        if(im){ctx.drawImage(im,48,y-27,42,42)}
        ctx.fillStyle='#e6edf3';
        ctx.font='600 23px Oswald, sans-serif';
        ctx.fillText(row.querySelector('.n').textContent,106,y);
        const p=row.querySelector('.p').textContent;
        if(p){ctx.font='400 18px Oswald, sans-serif';ctx.fillStyle='#6b7683';ctx.fillText(p,106,y+24)}
        y+=60;
      }
      // футер
      ctx.font='500 20px Oswald, sans-serif';
      ctx.fillStyle='#6b7683';
      ctx.fillText('hz1337 · gandon32208.github.io/hz1337',48,H-34);
      const a=document.createElement('a');
      a.download='build-'+h.name.toLowerCase().replace(/[^a-zа-яё0-9]+/gi,'-')+'.png';
      a.href=cv.toDataURL('image/png');
      a.click();
      btn.textContent='Скачано ✓';
      setTimeout(()=>btn.textContent=old,1500);
    }catch(e){
      console.warn('share error',e);
      btn.textContent='Не получилось — попробуй ещё раз';
      setTimeout(()=>btn.textContent=old,2500);
    }
  });
})();
