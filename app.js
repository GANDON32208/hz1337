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
const CACHE_V='cv7'; // единая версия формата кеша — бампать при изменении структуры
/* переводы ролей/слоганов для новых героев, у которых в API ещё нет русской локализации */
const ROLE_RU_MANUAL={
  63:'Парит с зонтиком и вытягивает жизнь из врагов',
  64:'Выслеживает добычу и казнит отставших',
  65:'Метко стреляет из арбалета и добивает добычу',
  66:'Прёт напролом и сокрушает врагов кулаками',
  67:'Поддерживает союзников и наказывает врагов книгой',
  69:'Открывает порталы и утаскивает врагов в отель',
  72:'Таранит врагов с разбега и наводит ужас',
  76:'Призывает духов и добивает врагов выстрелом в упор',
  77:'Фехтует на шпагах и молниеносно наказывает',
  78:'Взрывает всё вокруг и не боится помирать',
  79:'Усыпляет врагов и угощает союзников чаем',
  80:'В ярости терзает врагов когтями и клыками',
  81:'Гарцует на единороге и ослепляет врагов',
  84:'Командует крысиной стаей и палит из пушки',
  85:'Разыгрывает партию как по нотам и ставит мат',
  86:'Порхает по полю боя и заливает врагов красками',
  87:'Лечит союзников и карает врагов шприцами',
  88:'Колдует из избушки на курьих ножках',
};
const HERO_TYPE_RU={marksman:'Стрелок',mystic:'Маг',brawler:'Боец',assassin:'Убийца',healer:'Поддержка'};
const HERO_TYPES=['marksman','mystic','brawler','assassin','healer'];
/* якоря разделов для липкой навигации и ссылок */
const SEC={ranks:'rankCard',abilities:'abilCard',counters:'counterCard',build:'sidebar'};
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
  const [en,ru]=await Promise.all([
    fetch(API+'/v1/assets/heroes?language=english').then(r=>r.json()),
    fetch(API+'/v1/assets/heroes?language=russian').then(r=>r.json()).catch(()=>[])
  ]);
  if(!Array.isArray(en)||!en.length||!en[0].images)throw new Error('API героев вернул неожиданный формат');
  const ruMap=new Map((Array.isArray(ru)?ru:[]).map(h=>[h.id,h]));
  const mapped=en.filter(h=>h.player_selectable&&h.development_state==='release'&&!h.disabled)
    .map(h=>{
      const r=ruMap.get(h.id);
      const type=h.hero_type||'';
      const roleRu=(r&&r.description&&r.description.role)||ROLE_RU_MANUAL[h.id]||h.description&&h.description.role||'';
      return {id:h.id,name:h.name,ru:(r&&r.name)||'',type,typeRu:HERO_TYPE_RU[type]||'',cx:+h.complexity||0,
        role:roleRu,
        accent:(h.colors&&h.colors.style_hex)||'',
        tags:Array.isArray(h.tags)?h.tags:[],
        img:h.images&&(h.images.icon_hero_card_webp||h.images.icon_hero_card),
        bg:h.images&&(h.images.background_image_webp||h.images.background_image),
        small:h.images&&(h.images.icon_image_small_webp||h.images.icon_image_small),
        nameImg:h.images&&(h.images.name_image_webp||h.images.name_image),
        sigs:h.items?[h.items.signature1,h.items.signature2,h.items.signature3,h.items.signature4].filter(Boolean):[]};
    })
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
// подчищаем любые ключи не текущей версии кеша (кроме темы и последнего героя) + старый кеш курсора
(function(){try{
  localStorage.removeItem('hz1337:cursor_v4');
  const suf='_'+CACHE_V;
  for(let i=localStorage.length-1;i>=0;i--){
    const k=localStorage.key(i);
    if(k&&k.startsWith('hz1337:')&&!k.endsWith(suf)&&!k.startsWith('hz1337:theme')&&!k.startsWith('hz1337:last_hero'))localStorage.removeItem(k);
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

/* ---------- hash-адресация: #hero=13&b=981475&s=order ---------- */
function hashParams(){
  const h=location.hash||'';
  const m=h.match(/hero=(\d+)/);
  const b=h.match(/[?&]b=(\d+)/);
  const s=h.match(/[?&]s=([a-z]+)/);
  return {hero:m?+m[1]:null,build:b?+b[1]:null,sec:s?s[1]:null};
}
function hashHero(){return hashParams().hero}
let currentSec=null;
function writeHash(heroId,buildId,sec,mode){
  const parts=['#hero='+heroId];
  if(buildId)parts.push('b='+buildId);
  if(sec)parts.push('s='+sec);
  const url=location.pathname+location.search+parts.join('&');
  try{
    if(mode==='push')history.pushState(null,'',url);
    else if(mode==='replace')history.replaceState(null,'',url);
  }catch(e){}
}

/* ---------- загрузка справочников ---------- */
async function init(){
  const hp=hashParams();
  currentSec=SEC[hp.sec]?hp.sec:null;
  HEROES=await loadHeroes();
  const slim=await loadItems();
  ITEMS=slim.items; ABILITIES=slim.abilities;
  renderStrip();
  const byHash=hp.hero;
  let last=0;try{last=+localStorage.getItem('hz1337:last_hero')||0}catch(e){}
  const first=HEROES.find(h=>h.id===byHash)||HEROES.find(h=>h.id===last)||HEROES[0];
  // мгновенно центрируем выбранного героя без анимации
  const chip0=document.querySelector(`.hero-chip[data-id="${first.id}"]`);
  if(chip0){
    const strip0=document.getElementById('strip');
    if(axisV(strip0))strip0.scrollTop=centerScrollFor(strip0,chip0);
    else strip0.scrollLeft=centerScrollFor(strip0,chip0);
  }
  initUI();
  // тренд винрейта (дневные снимки в data/hero-trend.json) — грузится параллельно, карточка не ждёт
  loadHeroTrend();
  // статистика для «меты недели», сортировок и сравнения — грузится в фоне
  loadRankRows().then(()=>{renderMetaWeek();refreshOpenOverlays()}).catch(()=>{});
  await selectHero(first.id,{init:true});
  const st=document.getElementById('dataStamp');
  if(st)st.textContent='· данные загружены в '+new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
  if(currentSec)setTimeout(()=>scrollToSec(currentSec,false),60);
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
    if(h.accent)el.style.setProperty('--chip-accent',h.accent);
    el.innerHTML=`<div class="chipimg"><img class="cbg" loading="lazy" draggable="false" src="${h.small||''}" alt=""><img class="cface" loading="lazy" draggable="false" src="${h.small||''}" alt=""></div><div class="n">${escapeHtml(h.name)}</div>`;
    el.tabIndex=-1;el.setAttribute('role','option');el.setAttribute('aria-selected','false');el.setAttribute('aria-label','Выбрать героя: '+h.name+(h.ru?' ('+h.ru+')':''));
    el.addEventListener('click',()=>selectHero(h.id,{scroll:true}));
    el.addEventListener('keydown',e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();selectHero(h.id,{scroll:true,focus:true});return}
      const vert=axisV(strip);
      const prevKey=vert?'ArrowUp':'ArrowLeft',nextKey=vert?'ArrowDown':'ArrowRight';
      if(e.key===prevKey||e.key===nextKey||e.key==='Home'||e.key==='End'){
        e.preventDefault();
        const chips=[...strip.querySelectorAll('.hero-chip')].filter(c=>c.style.display!=='none');
        let i=chips.indexOf(el);
        if(e.key==='Home')i=0;
        else if(e.key==='End')i=chips.length-1;
        else i=Math.min(chips.length-1,Math.max(0,i+(e.key===nextKey?1:-1)));
        const t=chips[i];
        if(t)selectHero(+t.dataset.id,{scroll:true,focus:true});
      }
    });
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
  // прятать стрелки и затухания на краях ленты
  function updateArrows(){
    const v=axisV(strip);
    const max=v?strip.scrollHeight-strip.clientHeight:strip.scrollWidth-strip.clientWidth;
    const pos=v?strip.scrollTop:strip.scrollLeft;
    const l=document.getElementById('stripL'),r=document.getElementById('stripR');
    if(l){l.style.opacity=pos<=2?'0':'1';l.style.pointerEvents=pos<=2?'none':'auto'}
    if(r){r.style.opacity=pos>=max-2?'0':'1';r.style.pointerEvents=pos>=max-2?'none':'auto'}
    const wrap=strip.closest('.strip-wrap');
    if(wrap){
      wrap.classList.toggle('sf-top',pos>2);
      wrap.classList.toggle('sf-bot',pos<max-2);
    }
  }
  window.__stripFades=()=>{syncArrowDirs();updateArrows()};
  syncArrowDirs();
  updateArrows();
  strip.addEventListener('scroll',()=>{requestAnimationFrame(updateArrows)},{passive:true});
  window.addEventListener('resize',()=>{clearTimeout(window.__arT);window.__arT=setTimeout(()=>{syncArrowDirs();updateArrows()},150)});
  sweepLoaded();
}

/* ---------- поиск по героям (английское и русское имя) ---------- */
function heroMatch(h,q){
  if(!q)return true;
  const s=(h.name+' '+h.ru+' '+h.typeRu+' '+h.role+' '+(h.tags||[]).join(' ')).toLowerCase();
  return q.split(/\s+/).every(w=>s.includes(w));
}
function filterHeroes(q){
  q=q.trim().toLowerCase();
  let first=null,vis=0;
  document.querySelectorAll('.hero-chip').forEach(c=>{
    const h=HEROES.find(x=>x.id==c.dataset.id);
    const show=heroMatch(h,q);
    c.style.display=show?'':'none';
    if(show){if(!first)first=h;vis++}
  });
  const no=document.getElementById('noRes');
  if(no)no.style.display=vis?'none':'flex';
  const fades=window.__stripFades;
  if(fades)fades();
  return first;
}

/* ---------- выбор героя ---------- */
async function selectHero(id,opts){
  opts=opts||{};
  if(currentHero===id)return;
  currentHero=id;
  try{localStorage.setItem('hz1337:last_hero',String(id))}catch(e){}
  if(!opts.init&&!opts.fromHash)writeHash(id,opts.build||null,currentSec,'push');
  else if(opts.init)writeHash(id,opts.build||null,currentSec,'replace');
  // выбран герой не из отфильтрованной ленты — сбрасываем поиск, чтобы его чип был виден
  if(heroFilterEl.value){heroFilterEl.value='';filterHeroes('')}
  const chips=[...document.querySelectorAll('.hero-chip')];
  chips.forEach(c=>{const on=+c.dataset.id===id;c.classList.toggle('active',on);c.setAttribute('aria-selected',on?'true':'false');c.tabIndex=on?0:-1});
  const chip=document.querySelector(`.hero-chip[data-id="${id}"]`);
  if(chip&&opts.scroll)centerChipSmooth(chip);
  if(chip&&opts.focus)chip.focus({preventScroll:true});

  const h=HEROES.find(x=>x.id===id);
  // акцентный цвет героя (из API) — подсветка карточки, активного чипа, баров
  document.documentElement.style.setProperty('--hero-accent',h.accent||'#e8400d');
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
  hc.classList.remove('is-loading','slide-in');void hc.offsetWidth;hc.classList.add('slide-in');
  // подпись под именем: русское имя · слоган; роль и сложность — в теге сверху
  const dots=h.cx?'●'.repeat(Math.min(4,h.cx))+'○'.repeat(Math.max(0,4-h.cx)):'';
  const subParts=[];
  if(h.ru)subParts.push('<b>'+escapeHtml(h.ru)+'</b>');
  if(h.role)subParts.push(escapeHtml(h.role));
  document.getElementById('heroSub').innerHTML=subParts.join('<span class="hsep">·</span>');
  const htag=document.getElementById('heroTag');
  if(h.typeRu||dots){
    htag.innerHTML=(h.typeRu?'<span class="ht-type">'+escapeHtml(h.typeRu)+'</span>':'')+(dots?'<span class="ht-dots" title="Сложность '+h.cx+' из 4" aria-label="Сложность '+h.cx+' из 4">'+dots+'</span>':'');
    htag.hidden=false;
  }else htag.hidden=true;
  // мини-шапка
  document.getElementById('mhImg').src=h.small||'';
  document.getElementById('mhName').textContent=h.name;
  document.getElementById('mhWr').style.display='none';
  document.getElementById('mhBuild').textContent='';

  const listLoading=document.getElementById('listLoading');
  const itemList=document.getElementById('itemList');
  itemList.innerHTML='<div class="skel skel-row"></div>'.repeat(6);
  listLoading.style.display='none';
  const rankRow0=document.getElementById('rankRow');
  if(rankRow0)rankRow0.innerHTML='<span class="skel rcb-skel"></span>'.repeat(8);
  document.getElementById('rankMeta').textContent='';
  document.getElementById('buildName').textContent='Билд';
  document.getElementById('buildMeta').textContent='';
  document.getElementById('bswitch').innerHTML='';
  bScroller.reset();
  document.getElementById('bpicker').innerHTML='';
  document.getElementById('bpicker').hidden=true;
  document.getElementById('bpickBtn').hidden=true;
  document.getElementById('bpickBtn').setAttribute('aria-expanded','false');
  document.getElementById('mbar').hidden=true;
  const cid=document.getElementById('copyIdBtn');
  delete cid.dataset.orig;
  cid.textContent='Скопировать ID билда';
  clearTimeout(swapTimer);swapTimer=null;pending=null;
  clearTimeout(aim.timer);aim.hover=null;selRow=null;
  document.getElementById('dContent').classList.remove('swap');
  document.getElementById('dImg').style.visibility='hidden';
  document.getElementById('dName').textContent='Наведись на предмет';
  document.getElementById('dSub').innerHTML='';
  document.getElementById('dTxt').textContent='Здесь появится описание предмета из игры.';
  txtFades();
  // карточки не прячем при смене героя (иначе всё, что ниже, прыгает): ранги показывают скелетон, способности сразу перерисовываются
  document.getElementById('heroWr').style.display='none';
  document.getElementById('heroPick').style.display='none';
  renderHeroTrend(id);
  hideTip();

  // контрпики — отдельно, они зависят от выбранного ранга
  refreshCounters(id);
  // способности рисуем сразу, не дожидаясь билда и статистики раскачки (шаги/«рекомендуется» подтянутся следом)
  renderAbilities(id);
  const [builds,order]=await Promise.allSettled([loadBuilds(id),loadOrder(id)]);
  if(currentHero!==id)return; // пока грузили, пользователь уже выбрал другого героя
  if(order.status==='fulfilled')renderOrderStats(order.value,id);
  renderHeroRanks(id);
  if(builds.status==='fulfilled'&&builds.value.length){
    heroBuilds=builds.value;
    renderBuildSwitcher();
    const want=opts.build||(opts.init?hashParams().build:null);
    const sel=want?heroBuilds.find(x=>x.hero_build.hero_build_id===want):null;
    renderBuild(sel||heroBuilds[0]);
  }
  else{
    heroBuilds=[];
    listLoading.style.display='block';
    listLoading.innerHTML='<span class="err">Не удалось загрузить билд.</span><br><button class="cta ghost retry-btn" id="retryBuild" type="button">Повторить</button>';
    document.getElementById('retryBuild').onclick=()=>{delete euBuildCache[id];currentHero=null;selectHero(id,{scroll:false});};
  }
}

/* имя категории как в игре: #Citadel_HeroBuilds_MidGame → Mid Game */
function catDisplayName(n){
  let s=String(n).replace(/^#Citadel_HeroBuilds_/i,'');
  return s.replace(/([a-z\d])([A-Z])/g,'$1 $2');
}
/* стадии игры в билде: ранняя / средняя / поздняя + авторские категории */
const STAGE_INFO={
  early:{ru:'Ранняя игра',short:'Ранняя',en:'Early Game',num:'1'},
  mid:{ru:'Средняя игра',short:'Средняя',en:'Mid Game',num:'2'},
  late:{ru:'Поздняя игра',short:'Поздняя',en:'Late Game',num:'3'},
  custom:{ru:'',short:'',en:'',num:'✦'}
};
function stageOfCategory(name){
  const s=catDisplayName(name).toLowerCase();
  if(/early/.test(s))return 'early';
  if(/mid/.test(s))return 'mid';
  if(/late/.test(s))return 'late';
  return 'custom';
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
    const wantName=(ov.add.name||'').trim().toLowerCase();
    // убираем и удалённый билд, и его дубликат с тем же названием
    result=result.filter(x=>x.hero_build.hero_build_id!==ov.remove&&(x.hero_build.name||'').trim().toLowerCase()!==wantName);
    let pinned=result.find(x=>x.hero_build.hero_build_id===ov.add.id);
    if(!pinned){
      const d=await jget(`${API}/v1/builds/${heroId}/${ov.add.id}`,null);
      if(d&&d.hero_build){d.hero_build.name=ov.add.name;pinned={hero_build:d.hero_build,num_favorites:d.num_favorites,community:true}}
    }
    // закреплённый билд — первым в списке и с бейджем «Лучший билд»
    if(pinned){
      pinned.featured=true;
      result=[pinned,...result.filter(x=>x!==pinned)];
    }
  }
  // дубли имён не показываем
  const seen=new Set();
  result=result.filter(x=>{const n=(x.hero_build.name||'').toLowerCase().trim();if(seen.has(n))return false;seen.add(n);return true});
  euBuildCache[heroId]=result;
  return result;
}
/* бейджи и краткая строка метрик для списка билдов */
function buildBadges(b){
  let s='';
  if(b.featured)s+='<span class="badge-best">★ Лучший билд</span>';
  else if(b.eu)s+='<span class="badge-eu">Топ EU</span>';
  else if(b.community)s+='<span class="badge-comm">Сообщество</span>';
  return s;
}
function buildMetaLine(b){
  const parts=[];
  if(b.eu)parts.push(`${b.eu.m} матчей · винрейт ${b.eu.wr}%`);
  if(b.num_favorites)parts.push('❤ '+b.num_favorites);
  const ts=b.hero_build.last_updated_timestamp;
  if(ts)parts.push('обновлён '+new Date(ts*1000).toLocaleDateString('ru-RU'));
  return parts.join(' · ');
}
function closeBpicker(){
  const pk=document.getElementById('bpicker'),pb=document.getElementById('bpickBtn');
  if(pk)pk.hidden=true;if(pb)pb.setAttribute('aria-expanded','false');
}
function renderBuildSwitcher(){
  const sw=document.getElementById('bswitch');
  sw.innerHTML='<span class="bthumb" id="bthumb"></span>';
  const pk=document.getElementById('bpicker');
  pk.innerHTML='';
  heroBuilds.forEach((b,i)=>{
    const btn=document.createElement('button');
    btn.type='button';
    btn.textContent=b.hero_build.name.trim();
    btn.title=b.hero_build.name;
    btn.addEventListener('click',()=>{if(currentBuild!==b)renderBuild(b)});
    sw.appendChild(btn);
    // строка в полном списке: название, бейдж, метрики
    const row=document.createElement('button');
    row.type='button';row.className='bpick-row';row.dataset.idx=i;
    row.innerHTML=`<span class="bpick-name"><span>${escapeHtml(b.hero_build.name.trim())}</span>${buildBadges(b)}</span><span class="bpick-meta">${escapeHtml(buildMetaLine(b))}</span>`;
    row.addEventListener('click',()=>{renderBuild(b);closeBpicker()});
    pk.appendChild(row);
  });
  const cnt=document.getElementById('bpickCount');
  if(cnt)cnt.textContent=heroBuilds.length;
  const pb=document.getElementById('bpickBtn');
  if(pb)pb.hidden=heroBuilds.length<2; // один билд — список не нужен
  pk.hidden=true;if(pb)pb.setAttribute('aria-expanded','false');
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
  document.querySelectorAll('#bpicker .bpick-row').forEach((r,i)=>r.classList.toggle('on',heroBuilds[i]===data));
}
function renderBuild(data){
  let costSum=0;
  if(!data){document.getElementById('listLoading').innerHTML='<span class="err">Билд не найден.</span>';return}
  currentBuild=data;
  markBuild(data);
  const b=data.hero_build;
  document.getElementById('buildName').textContent=b.name;
  document.getElementById('mhBuild').textContent=b.name;
  const up=new Date((b.last_updated_timestamp||0)*1000);
  const fav=data.num_favorites?(' · ❤ '+data.num_favorites):'';
  const eu=data.eu?` · Европа: ${data.eu.m} матчей у топ-игроков, винрейт ${data.eu.wr}%`:'';
  const cid=document.getElementById('copyIdBtn');
  delete cid.dataset.orig;
  cid.textContent='Скопировать ID билда: '+b.hero_build_id;
  cid.onclick=async()=>{
    const ok=await copyText(String(b.hero_build_id));
    if(ok){flashBtn(cid,'ID скопирован ✓',1400);toast('ID билда '+b.hero_build_id+' скопирован')}
    else toast('Не удалось скопировать. ID билда: '+b.hero_build_id);
  };
  // выбранный билд сохраняется в ссылке (#hero=13&b=...)
  if(currentHero===b.hero_id)writeHash(currentHero,b.hero_build_id,currentSec,'replace');
  document.getElementById('listLoading').style.display='none';

  // раскачка скиллов из этого билда (перекрывает статистическую): шаги на ромбах + «Рекомендуется»
  const cc=b.details&&b.details.ability_order&&b.details.ability_order.currency_changes;
  if(Array.isArray(cc)&&cc.length){
    applyAbilityOrder('build',cc,b.hero_id,'');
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
  let n=0; // номер предмета для каскадной анимации
  const stag=el=>el.style.setProperty('--i',Math.min(n++,28));
  const stageCounts={early:0,mid:0,late:0};
  let groupIdx=0;
  for(const c of cats){
    const ids=(c.mods||[]).map(m=>m.ability_id);
    const resolved=ids.map(id=>ITEMS[id]).filter(Boolean);
    if(!resolved.length)continue;
    const stage=stageOfCategory(c.name);
    const orig=catDisplayName(c.name);
    let grpCost=0;
    resolved.forEach(it=>{names.push(it.name);costSum+=(it.cost||0);grpCost+=(it.cost||0)});
    if(stageCounts[stage]!=null)stageCounts[stage]+=resolved.length;
    const info=STAGE_INFO[stage];
    const g=document.createElement('div');
    g.className='igroup stage-'+stage;
    g.dataset.stage=stage;
    g.style.setProperty('--gi',groupIdx++);
    const headTitle=stage==='custom'?orig:info.ru;
    const headSub=stage==='custom'?'авторская категория':info.en;
    g.innerHTML=`<div class="cat"><span class="stage-ico" aria-hidden="true">${info.num}</span><span class="cat-txt"><b class="stage-name" title="${escapeHtml(orig)}">${escapeHtml(headTitle)}</b><small class="cat-orig">${escapeHtml(headSub)}</small></span>${grpCost?`<span class="cat-sum" title="Сумма предметов категории">$${grpCost.toLocaleString('ru-RU')}</span>`:''}</div>`;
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
  // наглядная шкала стадий игры: ранняя → средняя → поздняя
  const stagesPresent=['early','mid','late'].filter(s=>stageCounts[s]>0);
  if(stagesPresent.length){
    const rail=document.createElement('div');
    rail.className='stage-rail';
    rail.setAttribute('aria-label','Стадии игры в билде');
    rail.innerHTML=['early','mid','late'].map(s=>{
      const info=STAGE_INFO[s];
      const on=stageCounts[s]>0;
      return `<div class="sr-seg ${s}${on?' on':''}"><span class="sr-num">${info.num}</span><span class="sr-txt"><b>${info.short}</b><small>${on?stageCounts[s]+' предм.':'нет в билде'}</small></span></div>`;
    }).join('<i class="sr-line" aria-hidden="true"></i>');
    list.insertBefore(rail,list.firstChild);
  }
  const copyBtn=document.getElementById('copyBtn');
  delete copyBtn.dataset.orig;
  copyBtn.textContent='Скопировать предметы билда';
  copyBtn.onclick=async()=>{
    const ok=await copyText(names.join('\n'));
    if(ok){flashBtn(copyBtn,'Скопировано ✓',1400);toast('Предметы билда скопированы · '+names.length+' шт.')}
    else toast('Не удалось скопировать список предметов');
  };
  // сразу показать первый предмет
  const first=list.querySelector('.item');
  if(first)selectItem(first);
  // мета после подсчёта суммы предметов
  const sum=costSum?(' · сумма билда $'+costSum.toLocaleString('ru-RU')):'';
  const best=data.featured?'<span class="badge-best">★ Лучший билд</span> · ':'';
  document.getElementById('buildMeta').innerHTML=
    best+'из игры · обновлён '+up.toLocaleDateString('ru-RU')+fav+sum+eu+
    ' · <a href="'+API+'/v1/builds/'+b.hero_id+'/'+b.hero_build_id+'" target="_blank" rel="noopener" style="color:inherit">JSON</a>';
  reveal(document.getElementById('sidebar'));
  document.getElementById('mbar').hidden=false;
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
  // offsetTop строки считается от .igroup, а не от #itemList — суммируем смещения до списка
  let top=0;
  for(let el=row;el&&el!==list;el=el.offsetParent)top+=el.offsetTop+(el.offsetParent?el.offsetParent.clientTop:0);
  hl.style.transform=`translateY(${top}px)`;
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

/* панель описания прилипает под мини-шапкой — тень, когда она «висит» над списком */
addEventListener('scroll',()=>{
  lastScrollT=performance.now();
  const box=document.getElementById('descBox');
  box.classList.toggle('stuck',box.getBoundingClientRect().top<=parseFloat(getComputedStyle(box).top)+0.5);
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
/* ---------- способности: панель как в игре — 4 колонки, ромбы улучшений 5 / 2 / 1 ---------- */
const AB_UP_COST=[1,1,2,5]; // индекс = номер улучшения (1..3)
let abilView={hero:null,map:null,rec:null,source:null,meta:''};
function abilPlural(n){const m=n%10,d=n%100;if(m===1&&d!==11)return 'очко';if(m>=2&&m<=4&&(d<10||d>=20))return 'очка';return 'очков'}

/* привести порядок прокачки к шагам {id, unlock}: из билда (currency_changes) или из статистики (список id) */
function normalizeAbilOrder(kind,list){
  const steps=[];
  if(kind==='build'){
    for(const s of list||[]){
      const id=+((s&&s.ability_id)||0);
      if(id)steps.push({id,unlock:s.currency_type===2});
    }
  }else{
    const seen=new Set();
    for(const raw of list||[]){
      const id=+raw;
      if(!id)continue;
      steps.push({id,unlock:!seen.has(id)});
      seen.add(id);
    }
  }
  return steps;
}
/* применяет раскачку к панели: «шаг N» на ромбах, бейдж «Рекомендуется», навигатор «Что качать дальше» */
function applyAbilityOrder(kind,list,heroId,metaText){
  heroId=+heroId;
  if(abilView.hero!==heroId||currentHero!==heroId)return;
  const steps=normalizeAbilOrder(kind,list);
  if(!steps.length)return;
  const sigs=[...document.querySelectorAll('#abilGrid .ab-row')].map(r=>+r.dataset.id).filter(Boolean);
  const map={},upCount={},seq=[];
  let rec=null;
  // в билдах встречаются дубли шагов, повторные «открытия» и чужие способности — берём только валидную раскачку этого героя
  steps.forEach(s=>{
    if(!sigs.includes(s.id))return;
    const ab=ABILITIES[s.id];
    const e=map[s.id]||(map[s.id]={});
    if(s.unlock){
      if(e.unlock!=null)return; // способность уже открыта выше — повтор игнорируем
      const n=seq.length+1;
      e.unlock=n;
      if(ab)seq.push({id:s.id,unlock:true,name:ab.name,icon:ab.img,step:n});
      return;
    }
    const done=upCount[s.id]||0;
    if(done>=3)return; // все 3 улучшения способности уже учтены
    upCount[s.id]=done+1;
    const tier=done+1;
    const n=seq.length+1;
    if(e['t'+tier]==null)e['t'+tier]=n;
    if(tier===3&&rec==null)rec=s.id; // первая способность, доведённая до максимума
    if(ab)seq.push({id:s.id,unlock:false,tier,name:ab.name,icon:ab.img,step:n});
  });
  if(!seq.length)return;
  if(rec==null){
    let best=-1;
    for(const id of sigs){const c=upCount[id]||0;if(c>best){best=c;rec=id}}
  }
  if(kind==='build')metaText='раскачка из билда · '+seq.length+' шагов';
  abilView.map=map;abilView.rec=rec;abilView.source=kind;abilView.meta=metaText||'';abilView.steps=seq;abilView.stepIdx=0;
  clearTipPin();hideTip();
  const grid=document.getElementById('abilGrid');
  if(grid){
    grid.querySelectorAll('.ab-row').forEach(row=>{
      const id=+row.dataset.id;
      const e=map[id]||{};
      const ab=ABILITIES[id];
      if(!ab)return;
      row.classList.toggle('rec',id===rec);
      row.querySelectorAll('.ab-slot').forEach(slot=>{
        const n=+slot.dataset.slot;
        let html='';
        if(e.unlock===n)html=abUnlockMark(id,ab.name,n);
        else for(let t=1;t<=3;t++)if(e['t'+t]===n){html=abUpMark(id,ab,t,n);break}
        slot.innerHTML=html;
      });
    });
    grid.querySelectorAll('.ab-hero').forEach(item=>{
      const id=+item.dataset.id,isRec=id===rec;
      item.classList.toggle('rec',isRec);
      const badge=item.querySelector('.ab-rec');
      if(badge){
        badge.hidden=!isRec;
        badge.title=isRec?(kind==='build'?'Билд доводит эту способность до максимума первой':'По статистике эту способность доводят до максимума первой'):'';
      }
    });
  }
  const m=document.getElementById('abilMeta');
  if(m)m.textContent=metaText||'';
  renderAbilNav();
  setAbilStep(0);
}

/* «Что качать дальше»: пошаговый навигатор по раскачке (открытия способностей + улучшения) */
function renderAbilNav(){
  const nav=document.getElementById('abStepNav');
  if(!nav)return;
  const st=abilView.steps;
  if(!st||!st.length){nav.hidden=true;nav.innerHTML='';return}
  nav.hidden=false;
  nav.innerHTML=
    `<div class="ab-nav-top"><div class="ab-nav-title">Что качать дальше <span class="ab-nav-pos" data-pos></span></div>`+
    `<div class="ab-nav-btns"><button type="button" class="ab-nav-btn" data-nav="prev" aria-label="Предыдущий шаг" title="Предыдущий шаг">←</button>`+
    `<button type="button" class="ab-nav-btn next" data-nav="next">Вперёд <span aria-hidden="true">→</span></button></div></div>`+
    `<div class="ab-nav-act" data-act aria-live="polite"></div>`+
    `<div class="ab-nav-track" role="group" aria-label="Все шаги раскачки">`+
    st.map((s,k)=>{
      const what=s.unlock?'открыть способность':('улучшение '+s.tier);
      const lbl='Шаг '+(k+1)+' из '+st.length+': '+what+' — '+s.name;
      return `<button type="button" class="ab-seg" data-nav="step" data-i="${k}" title="${escapeHtml(lbl)}" aria-label="${escapeHtml(lbl)}"></button>`;
    }).join('')+`</div>`;
}
/* перейти к шагу раскачки i (0..N-1): подсвечивает ромб/иконку в панели и обновляет навигатор */
function setAbilStep(i){
  const st=abilView.steps,nav=document.getElementById('abStepNav');
  if(!st||!st.length||!nav)return;
  i=Math.max(0,Math.min(st.length-1,i));
  abilView.stepIdx=i;
  const cur=st[i];
  document.querySelectorAll('#abilGrid .cur').forEach(el=>el.classList.remove('cur'));
  document.querySelectorAll('#abilGrid .cur-step').forEach(el=>el.classList.remove('cur-step'));
  const row=document.querySelector(`#abilGrid .ab-row[data-id="${cur.id}"]`);
  const hero=document.querySelector(`#abilGrid .ab-hero[data-id="${cur.id}"]`);
  if(hero)hero.classList.add('cur-step');
  if(row){
    row.classList.add('cur-step');
    const mk=row.querySelector(cur.unlock?'.ab-unlock':`.ab-up[data-tier="${cur.tier}"]`);
    if(mk)mk.classList.add('cur');
  }
  if(hero&&cur.unlock){const ic=hero.querySelector('.ab-ico');if(ic)ic.classList.add('cur')}
  const pos=nav.querySelector('[data-pos]');
  if(pos)pos.textContent='шаг '+(i+1)+' из '+st.length;
  const act=nav.querySelector('[data-act]');
  if(act)act.innerHTML=cur.unlock
    ?`<span class="ab-nav-verb">Открыть способность</span><img class="ab-nav-ico" src="${escapeHtml(cur.icon||'')}" alt=""><b>${escapeHtml(cur.name)}</b>`
    :`<span class="ab-nav-verb">Улучшение ${cur.tier}</span><img class="ab-nav-ico" src="${escapeHtml(cur.icon||'')}" alt=""><b>${escapeHtml(cur.name)}</b><span class="ab-nav-cost"><i class="up-dia" aria-hidden="true"></i>${AB_UP_COST[cur.tier]} ${abilPlural(AB_UP_COST[cur.tier])}</span>`;
  nav.querySelectorAll('.ab-seg').forEach((s,k)=>{
    s.classList.toggle('on',k===i);
    s.classList.toggle('done',k<i);
    if(k===i)s.setAttribute('aria-current','step');else s.removeAttribute('aria-current');
  });
  const prev=nav.querySelector('[data-nav="prev"]'),next=nav.querySelector('[data-nav="next"]');
  if(prev)prev.disabled=i===0;
  if(next){next.disabled=i===st.length-1;next.innerHTML=i===st.length-1?'Готово ✓':'Вперёд <span aria-hidden="true">→</span>'}
}
(function bindAbilNav(){
  const nav=document.getElementById('abStepNav');
  if(!nav)return;
  nav.addEventListener('click',e=>{
    const b=e.target.closest&&e.target.closest('[data-nav]');
    if(!b||b.disabled)return;
    const st=abilView.steps;
    if(!st||!st.length)return;
    let i=abilView.stepIdx;
    if(b.dataset.nav==='prev')i--;else if(b.dataset.nav==='next')i++;else if(b.dataset.nav==='step')i=+b.dataset.i||0;
    setAbilStep(i);
  });
})();
function renderOrderStats(top,heroId){
  const wr=Math.round(100*top.wins/Math.max(1,top.wins+top.losses));
  applyAbilityOrder('stats',top.abilities,heroId==null?currentHero:heroId,`раскачка ${top.label} · винрейт ${wr}%`);
}
/* подпись и значение свойства улучшения: число со знаком, единицы из русской локализации или «10m» → «+10 м» */
function fmtUpgProp(p){
  const pr=PROPS[p.n]||{};
  const label=FALLBACK_PROPS[p.n]||pr.label||p.n;
  const raw=p.b;
  let num=null,unit='',text='';
  if(typeof raw==='number')num=raw;
  else{
    const s=String(raw).trim();
    if(/^[-+]?\d+(?:\.\d+)?$/.test(s))num=+s;
    else{
      const mu=s.match(/^([-+]?\d+(?:\.\d+)?)\s*m$/i),su=s.match(/^([-+]?\d+(?:\.\d+)?)\s*s$/i);
      if(mu){num=+mu[1];unit=' м'}
      else if(su){num=+su[1];unit=' с'}
      else text=s;
    }
  }
  if(num!=null){
    const abs=Math.abs(num);
    const ns=Number.isInteger(abs)?String(abs):String(+abs.toFixed(3));
    text=(num>0?'+':num<0?'−':'')+ns+(unit||pr.postfix||'');
  }else if(/^\d/.test(text))text='+'+text;
  return {label,value:text};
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
/* выбранный ранг (tier из API) или null = все ранги */
let selectedRankTier=null;
function rankNameByTier(tier){
  const ranks=rankRowsCache.ranks;
  const r=ranks&&ranks.find(x=>x.tier===tier);
  if(r)return r.name;
  const t=TIERS.find(x=>x.b===(tier===11?100:tier*9));
  return t?t.label.replace(/^матчи ранга /,''):'';
}
function rankMinBadge(tier){return tier===11?ETERNUS_BADGE:tier*9} // Eternus: badge 100+, остальные — нижняя граница тира
async function fetchCounterList(heroId,minBadge){
  const r=await jget(`${API}/v1/analytics/hero-counter-stats?hero_id=${heroId}`+(minBadge?'&min_average_badge='+minBadge:''),null);
  if(!Array.isArray(r)||!r.length)throw new Error('no counter data');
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
  return list;
}
async function loadCountersFallback(heroId){
  let best=null;
  for(const t of TIERS){
    let list;
    try{list=await fetchCounterList(heroId,t.b)}catch(e){continue}
    if(list.length>=CFG.COUNTER_MIN_LIST)return {hard:list.slice(0,5),easy:list.slice(-5).reverse(),label:t.label};
    if(!best&&list.length)best={hard:list.slice(0,5),easy:list.slice(-5).reverse(),label:t.label+' (мало данных)'};
  }
  return best;
}
async function loadCounters(heroId,tier){
  tier=tier==null?null:tier;
  const key=heroId+'_'+(tier==null?'all':tier);
  if(counterCache[key])return counterCache[key];
  // выбран конкретный ранг: сначала пробуем именно его (и выше)
  if(tier!=null){
    const rn=rankNameByTier(tier)||'ранг';
    const badge=rankMinBadge(tier);
    try{
      const list=await fetchCounterList(heroId,badge);
      if(list.length>=CFG.COUNTER_MIN_LIST){
        counterCache[key]={hard:list.slice(0,5),easy:list.slice(-5).reverse(),label:'матчи ранга '+rn+' и выше'};
        return counterCache[key];
      }
      if(list.length){
        const merged={hard:list.slice(0,5),easy:list.slice(-5).reverse(),label:'матчи ранга '+rn+' и выше (мало данных)'};
        counterCache[key]=merged;return merged;
      }
    }catch(e){}
  }
  const fb=await loadCountersFallback(heroId);
  if(fb){counterCache[key]=fb;return fb}
  throw new Error('no data');
}
let countersSeq=0;
function counterSkeletons(){
  return '<span class="skel cchip skel-c"></span>'.repeat(5);
}
async function refreshCounters(heroId){
  const seq=++countersSeq;
  const card=document.getElementById('counterCard');
  card.style.display='block';
  document.getElementById('counterMeta').textContent='загрузка…';
  document.getElementById('hardRow').innerHTML=counterSkeletons();
  document.getElementById('easyRow').innerHTML=counterSkeletons();
  const tier=selectedRankTier;
  try{
    const data=await loadCounters(heroId,tier);
    if(seq!==countersSeq||currentHero!==heroId||selectedRankTier!==tier)return;
    renderCounters(data);
  }catch(e){
    if(seq!==countersSeq||currentHero!==heroId)return;
    const key=heroId+'_'+(tier==null?'all':tier);
    delete counterCache[key];
    card.style.display='block';
    document.getElementById('counterMeta').textContent='';
    document.getElementById('hardRow').innerHTML='<span class="err">Не удалось загрузить контрпики.</span> <button class="cta ghost retry-btn" id="retryCounters" type="button">Повторить</button>';
    document.getElementById('easyRow').innerHTML='';
    const rb=document.getElementById('retryCounters');
    if(rb)rb.onclick=()=>refreshCounters(heroId);
  }
}

/* ---------- винрейт героя по рангам ---------- */
const rankRowsCache={};
const REDUCED_MOTION=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function fmtMatches(m){
  if(m>=1000000)return (m/1000000).toFixed(1)+'M';
  if(m>=1000)return (m/1000).toFixed(1)+'k';
  return String(m);
}
function computeRankStats(data){
  const byHero=new Map();let allPicks=0;
  for(const {rows} of data){
    if(!Array.isArray(rows))continue;
    for(const x of rows){
      allPicks+=(x.matches||0);
      let s=byHero.get(x.hero_id);
      if(!s){s={m:0,w:0};byHero.set(x.hero_id,s)}
      s.m+=(x.matches||0);s.w+=(x.wins||0);
    }
  }
  rankRowsCache.allPicks=allPicks;
  rankRowsCache.byHero=byHero;
  for(const h of HEROES){
    const s=byHero.get(h.id);
    if(s&&s.m)s.wr=s.w/s.m;
  }
}
/* старт текущего патча из ленты обновлений deadlock-api (Steam/форум): с него считаем рейтинговую статистику, как statlocker.gg */
async function loadPatchStart(){
  const c=cacheGet('patch_start_v1');
  if(c&&c.ts)return c;
  const feed=await fetch(API+'/v2/patches').then(r=>{if(!r.ok)throw new Error('patches → HTTP '+r.status);return r.json()});
  const list=(Array.isArray(feed)?feed:[])
    .map(e=>({ts:Math.floor(Date.parse(e&&e.pub_date)/1000)||0,title:((e&&e.title)||'').trim(),source:e&&e.source}))
    .filter(e=>e.ts>0&&(e.source==='forum'||/update|patch|hotfix|gameplay/i.test(e.title)));
  if(!list.length)throw new Error('в ленте нет патчей');
  list.sort((a,b)=>b.ts-a.ts);
  const p={ts:list[0].ts,title:list[0].title};
  cacheSet('patch_start_v1',p);
  return p;
}
async function loadRankRows(){
  if(rankRowsCache.rows)return rankRowsCache.rows;
  if(rankRowsCache.promise)return rankRowsCache.promise;
  rankRowsCache.promise=(async()=>{
    let ranks=await jget(API+'/v1/assets/ranks','ranks_v1');
    ranks=[...ranks].sort((a,b)=>a.tier-b.tier);
    let rows=cacheGet('stats_v2');
    if(!Array.isArray(rows)||rows.length!==ranks.length){
      const patch=await loadPatchStart();
      // как на statlocker.gg: только рейтинговые матчи с начала текущего патча; бакеты Initiate 9–17, Seeker 18–26, …,
      // Eternus 99–116 (топ-ранги); Obscurus (0) в рейтинге не встречается
      rows=await Promise.all(ranks.map(rk=>{
        const min=rk.tier*9, max=rk.tier===11?116:rk.tier*9+8;
        const url=`${API}/v1/analytics/hero-stats?bucket=no_bucket&match_mode=ranked&min_unix_timestamp=${patch.ts}&min_average_badge=${min}&max_average_badge=${max}`;
        return fetch(url).then(r=>{if(!r.ok)throw new Error('hero-stats → HTTP '+r.status);return r.json()}).then(r=>{
          if(!Array.isArray(r))throw new Error('hero-stats вернул не список');
          return {rk,rows:r};
        });
      }));
      cacheSet('stats_v2',rows);
    }
    rankRowsCache.ranks=ranks;
    rankRowsCache.rows=rows;
    computeRankStats(rows);
    fillRankSelect(ranks);
    return rows;
  })();
  try{return await rankRowsCache.promise}
  catch(e){rankRowsCache.promise=null;throw e}
}
function fillRankSelect(ranks){
  const sel=document.getElementById('rankFilter');
  if(!sel)return;
  sel.innerHTML='<option value="">Все ранги</option>'+ranks.map(r=>`<option value="${r.tier}">${escapeHtml(r.name)}</option>`).join('');
  sel.value=selectedRankTier==null?'':String(selectedRankTier);
  sel.onchange=()=>onRankPick(sel.value===''?null:+sel.value,true);
}
/* строка выбранного ранга для героя */
function rankRowFor(data,heroId,tier){
  const ent=data.find(x=>x.rk.tier===tier);
  if(!ent)return null;
  const s=(ent.rows||[]).find(x=>x.hero_id===heroId);
  return s?{rk:ent.rk,s,ent}:null;
}
/* выбор ранга: клик по чипу / селект */
function onRankPick(tier,fromSelect){
  if(fromSelect)selectedRankTier=tier;
  else selectedRankTier=(selectedRankTier===tier)?null:tier;
  applyRankSelection();
  refreshCounters(currentHero);
}
function animatePill(el,label,val,suffix,cls){
  el.className='hwr '+cls;
  el.style.setProperty('--ring',val);
  if(REDUCED_MOTION){el.textContent=label+val+suffix;return}
  const from=Math.max(0,val-16),t0=performance.now(),dur=CFG.WR_ANIM_MS;
  (function tick(now){
    const p=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-p,3);
    el.textContent=label+Math.round(from+(val-from)*e)+suffix;
    if(p<1)requestAnimationFrame(tick);
  })(t0);
}
function animatePick(el,label,val,suffixVal){
  el.className='hwr mid';
  if(REDUCED_MOTION||isNaN(val)){el.textContent=label+val.toFixed(1)+suffixVal;return}
  const from=Math.max(0,val-2.5),t0=performance.now(),dur=CFG.WR_ANIM_MS;
  (function tick(now){
    const p=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-p,3);
    el.textContent=label+(from+(val-from)*e).toFixed(1)+suffixVal;
    if(p<1)requestAnimationFrame(tick);
  })(t0);
}
/* пересчёт винрейта/пикрейта героя под выбранный ранг */
function applyRankSelection(){
  const data=rankRowsCache.rows;
  if(!data||!currentHero)return;
  const heroId=currentHero;
  const sel=document.getElementById('rankFilter');
  if(sel)sel.value=selectedRankTier==null?'':String(selectedRankTier);
  document.querySelectorAll('#rankRow .rcb').forEach(c=>{
    const on=selectedRankTier!=null&&+c.dataset.tier===selectedRankTier;
    c.classList.toggle('sel',on);
    c.setAttribute('aria-pressed',on?'true':'false');
  });
  const hw=document.getElementById('heroWr'),hp=document.getElementById('heroPick');
  const mh=document.getElementById('mhWr');
  const meta=document.getElementById('rankMeta');
  if(selectedRankTier==null){
    let totalM=0,totalW=0;
    for(const {rows} of data){
      const s=(rows||[]).find(x=>x.hero_id===heroId);
      if(s){totalM+=s.matches||0;totalW+=s.wins||0}
    }
    if(totalM>0){
      const ovr=Math.round(100*totalW/totalM);
      animatePill(hw,'Винрейт ',ovr,'% · '+fmtMatches(totalM)+' матчей',ovr>50?'good':(ovr<50?'bad':'mid'));
      const allPicks=rankRowsCache.allPicks||0;
      const pickRate=totalM/Math.max(1,allPicks/12)*100;
      animatePick(hp,'Пикрейт ',pickRate,'%');
      hw.style.display='inline-block';hp.style.display='inline-block';
      hw.title='Винрейт по всем рангам · '+totalM.toLocaleString('ru-RU')+' матчей · рейтинговые матчи текущего патча';
      hp.title='Пикрейт: как часто герой есть в составе матча — как на statlocker.gg';
      if(mh){mh.textContent='WR '+ovr+'%';mh.className='hwr '+(ovr>50?'good':(ovr<50?'bad':'mid'));mh.style.display='inline-block'}
      if(meta)meta.textContent='все ранги · '+fmtMatches(totalM)+' матчей';
    }else{
      hw.style.display='none';hp.style.display='none';if(mh)mh.style.display='none';
      if(meta)meta.textContent='нет данных по матчам';
    }
    return;
  }
  const rr=rankRowFor(data,heroId,selectedRankTier);
  const rn=rankNameByTier(selectedRankTier)||'ранг';
  if(!rr||!rr.s.matches){
    hw.className='hwr mid';hw.style.display='inline-block';hw.textContent='Винрейт — нет матчей';
    hp.style.display='none';if(mh)mh.style.display='none';
    if(meta)meta.textContent=rn+': нет матчей';
    return;
  }
  const wr=Math.round(100*rr.s.wins/rr.s.matches);
  animatePill(hw,'Винрейт ',wr,'% · '+fmtMatches(rr.s.matches)+' матчей ('+rn+')',wr>50?'good':(wr<50?'bad':'mid'));
  let rankPicks=0;
  for(const x of (rr.ent.rows||[]))rankPicks+=(x.matches||0);
  const pickRate=rr.s.matches/Math.max(1,rankPicks/12)*100;
  animatePick(hp,'Пикрейт ',pickRate,'%');
  hw.style.display='inline-block';hp.style.display='inline-block';
  hw.title='Винрейт по рангу '+rn+' · '+rr.s.matches.toLocaleString('ru-RU')+' матчей · рейтинговые матчи текущего патча';
  hp.title='Пикрейт в ранге '+rn+': как часто герой есть в составе матча';
  if(mh){mh.textContent='WR '+wr+'%';mh.className='hwr '+(wr>50?'good':(wr<50?'bad':'mid'));mh.style.display='inline-block'}
  if(meta)meta.textContent=rn+' · '+fmtMatches(rr.s.matches)+' матчей';
}
/* отрисовка графика винрейта по рангам + загрузка данных */
function renderHeroRanks(heroId){
  loadRankRows().then(data=>{
    if(currentHero!==heroId)return;
    const row=document.getElementById('rankRow');
    const card=document.getElementById('rankCard');
    row.innerHTML='';
    // собираем ряды героя по рангам
    const items=[];
    for(const {rk,rows} of data){
      const s=(rows||[]).find(x=>x.hero_id===heroId);
      if(!s||!s.matches)continue;
      items.push({rk,s,wr:s.wins/s.matches*100});
    }
    if(!items.length){
      card.style.display='none';
      applyRankSelection();
      return;
    }
    // шкала графика адаптивная, но всегда включает отметку 50%
    const mn=Math.min(...items.map(x=>x.wr)),mx=Math.max(...items.map(x=>x.wr));
    const lo=Math.min(46,Math.floor(mn-2)),hi=Math.max(56,Math.ceil(mx+1));
    row.style.setProperty('--p50',((50-lo)/(hi-lo)*100).toFixed(2));
    let idx=0;
    for(const it of items){
      const {rk,s}=it;
      const wr=Math.round(it.wr);
      const cls=wr>50?'good':(wr<50?'bad':'mid');
      const im=rk.images||{};
      const img=im.small_webp||im.small||im.large_webp||im.large||im.chalk_webp||im.chalk;
      const pct=Math.max(4,Math.min(100,(it.wr-lo)/(hi-lo)*100));
      const el=document.createElement('button');
      el.type='button';
      el.className='rcb';
      el.dataset.tier=rk.tier;
      el.setAttribute('aria-pressed',selectedRankTier===rk.tier?'true':'false');
      el.setAttribute('aria-label',`${rk.name}: винрейт ${wr}%, ${s.matches} матчей. Нажмите, чтобы отфильтровать`);
      el.title=`${rk.name}: винрейт ${wr}% · ${s.matches.toLocaleString('ru-RU')} матчей · клик — фильтр`;
      el.innerHTML=`<span class="rcb-val ${cls}"><span class="rv">${wr}</span>%</span>
        <span class="rcb-track"><i class="rcb-fill ${cls}"></i><span class="rcb-mid"></span></span>
        ${img?`<img class="rcb-ico" loading="lazy" src="${img}" alt="">`:'<span class="rcb-ico"></span>'}
        <span class="rcb-name">${escapeHtml(rk.name)}</span>
        <span class="rcb-m">${fmtMatches(s.matches)}</span>`;
      el.addEventListener('click',()=>onRankPick(rk.tier));
      row.appendChild(el);
      // столбец растёт с каскадной задержкой
      const fill=el.querySelector('.rcb-fill');
      const delay=90+idx*55;
      fill.style.height='0%';
      setTimeout(()=>{fill.style.height=pct.toFixed(1)+'%'},delay);
      // счётчик винрейта накручивается
      const rvEl=el.querySelector('.rv');
      if(!REDUCED_MOTION){
        const from=Math.max(0,wr-8),t0=performance.now()+140+idx*70,dur=950;
        (function tick(now){
          const p=Math.min(1,Math.max(0,(now-t0)/dur)),e=1-Math.pow(1-p,3);
          rvEl.textContent=Math.round(from+(wr-from)*e);
          if(p<1)requestAnimationFrame(tick);
        })(performance.now());
      }
      idx++;
    }
    card.style.display='block';
    row.setAttribute('aria-label','График винрейта по рангам: '+items.map(it=>it.rk.name+' '+Math.round(it.wr)+'%').join(', '));
    reveal(card,60);
    applyRankSelection();
    if(document.getElementById('metaWeek').hidden)renderMetaWeek();
    refreshOpenOverlays();
    sweepLoaded();
  }).catch(()=>{
    if(currentHero!==heroId)return;
    const card=document.getElementById('rankCard'),row=document.getElementById('rankRow');
    card.style.display='block';
    row.innerHTML='<span class="err">Не удалось загрузить статистику по рангам.</span> <button class="cta ghost retry-btn" id="retryRanks" type="button">Повторить</button>';
    const rb=document.getElementById('retryRanks');
    if(rb)rb.onclick=()=>{rankRowsCache.promise=null;rankRowsCache.rows=null;rankRowsCache.byHero=null;document.getElementById('rankRow').innerHTML='<span class="skel rcb-skel"></span>'.repeat(8);renderHeroRanks(heroId)};
  });
}
/* «мета недели»: топ героев по винрейту среди всех рангов */
function renderMetaWeek(){
  const box=document.getElementById('metaWeek');
  const byHero=rankRowsCache.byHero,allPicks=rankRowsCache.allPicks||0;
  if(!box||!byHero||!allPicks)return;
  let minM=5000;
  const all=HEROES.map(h=>{const s=byHero.get(h.id);return s&&s.m?{h,m:s.m,w:s.w,wr:s.w/s.m}:null}).filter(Boolean);
  if(all.filter(x=>x.m>=minM).length<3)minM=1500;
  const arr=all.filter(x=>x.m>=minM).sort((a,b)=>b.wr-a.wr).slice(0,3);
  if(!arr.length)return;
  box.innerHTML='<span class="mw-label">🔥 Мета недели</span>'+arr.map(x=>
    `<button class="mw-chip" type="button" data-id="${x.h.id}" style="--chip-accent:${x.h.accent||'#e8400d'}" title="${escapeHtml(x.h.name)}: винрейт ${(x.wr*100).toFixed(1)}% · ${fmtMatches(x.m)} матчей. Нажми, чтобы открыть"><img loading="lazy" src="${x.h.small||''}" alt=""><span>${escapeHtml(x.h.name)}</span><b>${(x.wr*100).toFixed(1)}%</b></button>`
  ).join('');
  box.hidden=false;
  box.querySelectorAll('.mw-chip').forEach(b=>b.onclick=()=>selectHero(+b.dataset.id,{scroll:true}));
  sweepLoaded();
}

const AB_BOLT='<svg viewBox="0 0 12 12" focusable="false"><path d="M7.1.9 2.5 6.5h2.6l-.7 4.6 5-6.2H6.7L7.1.9Z"/></svg>';
function abUnlockMark(aid,name,step){
  const lbl='Шаг '+step+': открыть способность «'+name+'»';
  return `<button type="button" class="ab-unlock" data-id="${aid}" data-step="${step}" aria-label="${escapeHtml(lbl)}" title="${escapeHtml(lbl)}"><span class="ab-dia" aria-hidden="true">${AB_BOLT}</span></button>`;
}
function abUpMark(aid,ab,tier,step){
  const cost=AB_UP_COST[tier];
  const lbl=ab.name+': улучшение '+tier+' — стоимость '+cost+' '+abilPlural(cost)+', шаг '+step;
  return `<button type="button" class="ab-up" data-tier="${tier}" data-id="${aid}" data-step="${step}" aria-label="${escapeHtml(lbl)}" title="${escapeHtml(lbl)}"><span class="ab-dia" aria-hidden="true">${AB_BOLT}</span><span class="ab-cost" aria-hidden="true">${cost}</span></button>`;
}
function renderAbilities(heroId){
  const card=document.getElementById('abilCard');
  const grid=document.getElementById('abilGrid');
  const h=HEROES.find(x=>x.id===heroId);
  const sigs=(h&&h.sigs)||[];
  const list=[];
  sigs.forEach(cls=>{
    const aid=ABILITY_BY_CLASS[cls];
    const ab=aid?ABILITIES[aid]:null;
    if(ab)list.push({aid,ab});
  });
  clearTipPin();hideTip();
  abilView={hero:heroId,map:null,rec:null,source:null,meta:'',steps:null,stepIdx:0};
  grid.innerHTML='';
  const nav=document.getElementById('abStepNav');
  if(nav){nav.hidden=true;nav.innerHTML=''}
  card.style.display=list.length?'block':'none';
  if(!list.length)return;
  const hint=document.getElementById('abilHint');
  if(hint)hint.textContent=isTouchDev
    ?'Фиолетовый ромб — открытие способности · белые ромбы 1 / 2 / 5 — улучшения (цена в очках способностей) · столбцы — шаги раскачки 1–16 · нажми на ромб или способность'
    :'Фиолетовый ромб — открытие способности · белые ромбы 1 / 2 / 5 — улучшения (цена в очках способностей) · столбцы — шаги раскачки 1–16 · наведи на ромб или способность';
  const meta=document.getElementById('abilMeta');
  if(meta)meta.textContent='наведи на улучшение, чтобы увидеть, что оно меняет';
  let top='',rows='';
  list.forEach(({aid,ab},idx)=>{
    const cd=ab.cd&&ab.cd!=='0'?('КД '+ab.cd+' с'):'';
    const dur=ab.dur&&ab.dur!=='0'?('длит. '+ab.dur+' с'):'';
    const metaLine=cd||dur||'пассивная';
    const nm=escapeHtml(ab.name),img=escapeHtml(ab.img||'');
    top+=`<article class="ab-hero" data-id="${aid}" style="--ai:${idx}">`+
      `<div class="ab-ico-wrap"><span class="ab-rec" hidden>Рекомендуется</span>`+
      `<button type="button" class="ab-ico" data-id="${aid}" aria-label="${nm} — описание способности"><img loading="lazy" src="${img}" alt="${nm}" draggable="false"></button></div>`+
      `<div class="ab-name" title="${nm}">${nm}</div>`+
      `<div class="ab-meta">${escapeHtml(metaLine)}</div></article>`;
    rows+=`<div class="ab-row" data-id="${aid}">`+
      `<button type="button" class="ab-rh" data-id="${aid}" aria-label="${nm} — описание способности" title="${nm}"><img loading="lazy" src="${img}" alt="" draggable="false"></button>`+
      Array.from({length:16},(_,k)=>`<div class="ab-slot" data-slot="${k+1}"></div>`).join('')+
      `</div>`;
  });
  grid.innerHTML=`<div class="ab-top">${top}</div><div class="ab-matrix" role="group" aria-label="Раскачка способностей: столбцы — шаги 1–16">${rows}</div>`;
  reveal(card,0);
  sweepLoaded();
}

function counterChip(x,cls){
  const h=HEROES.find(h=>h.id===x.id);
  if(!h)return null;
  const wr=Math.round(x.wr*100);
  const mm=x.m>=1000?((x.m/1000).toFixed(1)+'k'):x.m;
  const el=document.createElement('div');
  el.className='cchip '+cls;
  if(h.accent)el.style.setProperty('--chip-accent',h.accent);
  el.title=h.name+': винрейт '+wr+'% · '+x.m.toLocaleString('ru-RU')+' матчей — открыть билд';
  el.innerHTML=`<img loading="lazy" src="${h.img||h.small}" alt=""><div class="cb"><div class="n">${escapeHtml(h.name)}</div><div class="wr">винрейт ${wr}% · ${mm} матчей</div><div class="cbar"><i style="--w:${Math.max(0,Math.min(100,wr))}%"></i></div></div>`;
  el.tabIndex=0;el.setAttribute('role','button');
  el.setAttribute('aria-label','Матчап: '+h.name+', '+wr+'%');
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
  hard.forEach((x,i)=>{const c=counterChip(x,'bad');if(c){c.style.setProperty('--ci',i);hardRow.appendChild(c);any=true}});
  easy.forEach((x,i)=>{const c=counterChip(x,'good');if(c){c.style.setProperty('--ci',i);easyRow.appendChild(c)}});
  document.getElementById('counterMeta').textContent=(data.label||'')+' · клик откроет героя';
  card.style.display=any?'block':'none';
  if(any)reveal(card,0);
  sweepLoaded();
}

/* ---------- плавающий тултип ---------- */
const tipEl=document.getElementById('tip');
const isTouchDev=window.matchMedia&&matchMedia('(hover: none)').matches;
let tipPinned=null; // закреплённая кнопка (ромб улучшения или иконка способности)
function positionTip(e,anchor){
  tipEl.style.display='block';
  const tr=tipEl.getBoundingClientRect();
  if(e&&typeof e.clientX==='number'&&(e.clientX||e.clientY)){
    let x=e.clientX+14,y=e.clientY+16;
    if(x+tr.width>innerWidth-8)x=e.clientX-tr.width-14;
    if(y+tr.height>innerHeight-8)y=e.clientY-tr.height-16;
    tipEl.style.left=Math.max(8,x)+'px';
    tipEl.style.top=Math.max(8,y)+'px';
    return;
  }
  const r=(anchor&&anchor.getBoundingClientRect)?anchor.getBoundingClientRect():{left:innerWidth/2,top:innerHeight/2,width:0,height:0,bottom:innerHeight/2};
  let x=r.left+r.width/2-tr.width/2,y=r.top-tr.height-10;
  if(y<8)y=r.bottom+10;
  if(y+tr.height>innerHeight-8)y=Math.max(8,r.top-tr.height-10);
  x=Math.max(8,Math.min(innerWidth-tr.width-8,x));
  tipEl.style.left=Math.round(x)+'px';
  tipEl.style.top=Math.round(y)+'px';
}
function moveTip(e){
  const r=tipEl.getBoundingClientRect();
  let x=e.clientX+14,y=e.clientY+16;
  if(x+r.width>innerWidth-8)x=e.clientX-r.width-14;
  if(y+r.height>innerHeight-8)y=e.clientY-r.height-16;
  tipEl.style.left=Math.max(8,x)+'px';
  tipEl.style.top=Math.max(8,y)+'px';
}
function hideTip(){if(tipEl)tipEl.style.display='none'}
function setTipPin(el){
  if(tipPinned&&tipPinned!==el)tipPinned.classList.remove('pin');
  tipPinned=el;
  if(el)el.classList.add('pin');
}
function clearTipPin(){
  if(tipPinned)tipPinned.classList.remove('pin');
  tipPinned=null;
}
/* тултип способности: описание + перезарядка/длительность + шаг открытия в раскачке */
function showTip(ab,e,aid,anchor){
  const st=[];
  if(ab.cd&&ab.cd!=='0')st.push({l:'Перезарядка',v:ab.cd+' с',p:Math.min(100,ab.cd/60*100),c:''});
  if(ab.dur&&ab.dur!=='0')st.push({l:'Длительность',v:ab.dur+' с',p:Math.min(100,ab.dur/15*100),c:'dur'});
  const entry=aid!=null&&abilView.map?abilView.map[aid]:null;
  const foot=entry&&entry.unlock?`<div class="tu-foot">Открывается на шаге ${entry.unlock} раскачки${abilView.source==='build'?' билда':' по статистике'}</div>`:'';
  tipEl.innerHTML=`<div class="tn"><img src="${escapeHtml(ab.img||'')}" alt="">${escapeHtml(ab.name)}</div>`+
    (ab.desc?`<div class="td">${escapeHtml(ab.desc)}</div>`:'')+
    (st.length?`<div class="tstats">${st.map(s=>`<div class="tstat ${s.c}"><span>${escapeHtml(s.l)} · ${escapeHtml(s.v)}</span><i style="width:${s.p.toFixed(0)}%"></i></div>`).join('')}</div>`:'')+
    foot;
  positionTip(e,anchor);
}
/* тултип улучшения: что именно меняет выбранный ромб (улучшение 1 / 2 / 3) */
function showUpgTip(btn,e){
  if(!btn)return;
  if(tipPinned&&tipPinned!==btn)return;
  const aid=+btn.dataset.id||0;
  const ab=ABILITIES[aid];
  if(!ab)return;
  const tier=+btn.dataset.tier||1;
  const cost=AB_UP_COST[tier]||1;
  const upg=(ab.upg||[])[tier-1]||[];
  const seen=new Set(),rows=[];
  for(const p of upg){
    const key=p.n+'|'+p.b;
    if(seen.has(key))continue;
    seen.add(key);
    const f=fmtUpgProp(p);
    rows.push(`<div class="tu-row"><span>${escapeHtml(f.label)}</span><b>${escapeHtml(f.value)}</b></div>`);
  }
  const step=+(btn.dataset.step||0)||0;
  let foot='';
  if(step)foot='Шаг '+step+' раскачки '+(abilView.source==='build'?'билда':'по статистике матчей');
  else if(abilView.map)foot='Этого улучшения нет в текущей раскачке';
  tipEl.innerHTML=`<div class="tu-head"><span class="tu-tier">Улучшение ${tier}</span><span class="tu-cost"><i class="up-dia"></i>${cost} ${abilPlural(cost)}</span></div>`+
    `<div class="tu-ab"><img src="${escapeHtml(ab.img||'')}" alt=""><span>${escapeHtml(ab.name)}</span></div>`+
    `<div class="tu-rows">${rows.length?rows.join(''):'<div class="tu-row tu-none"><span>Числовых бонусов нет — эффект описан у способности</span></div>'}</div>`+
    (foot?`<div class="tu-foot">${escapeHtml(foot)}</div>`:'');
  positionTip(e,btn);
}
(function bindAbilTips(){
  const grid=document.getElementById('abilGrid');
  if(!grid)return;
  const SEL='.ab-up, .ab-ico, .ab-name, .ab-rh, .ab-unlock';
  const scopeOf=el=>el&&el.closest?el.closest('.ab-hero, .ab-row'):null;
  const abOf=el=>{
    const holder=el&&el.closest?el.closest('[data-id]'):null;
    const aid=holder?+holder.dataset.id:0;
    const ab=aid?ABILITIES[aid]:null;
    return ab?{aid,ab,scope:scopeOf(el)}:null;
  };
  grid.addEventListener('mouseover',e=>{
    const up=e.target.closest&&e.target.closest('.ab-up');
    if(up){
      if(tipPinned&&tipPinned!==up)return;
      up.classList.add('hov');
      showUpgTip(up,e);
      return;
    }
    const ico=e.target.closest&&e.target.closest('.ab-ico, .ab-name, .ab-rh, .ab-unlock');
    if(ico&&!tipPinned){
      const o=abOf(ico);
      if(o)showTip(o.ab,e,o.aid,ico);
    }
  });
  grid.addEventListener('mousemove',e=>{if(tipEl.style.display==='block')moveTip(e)});
  grid.addEventListener('mouseout',e=>{
    const from=e.target.closest&&e.target.closest(SEL);
    if(!from)return;
    const to=e.relatedTarget&&e.relatedTarget.closest&&e.relatedTarget.closest(SEL);
    if(from===to)return;
    const fromUp=from.classList.contains('ab-up'),toUp=!!(to&&to.classList.contains('ab-up'));
    // переходы внутри одной способности (иконка ↔ название, ромб ↔ ромб строки) не прячут тултип
    if(fromUp===toUp&&to&&scopeOf(from)===scopeOf(to))return;
    if(fromUp)from.classList.remove('hov');
    if(!tipPinned)hideTip();
  });
  grid.addEventListener('click',e=>{
    const up=e.target.closest&&e.target.closest('.ab-up');
    if(up){
      e.stopPropagation();
      if(tipPinned===up){clearTipPin();hideTip();up.classList.remove('hov');return}
      setTipPin(up);
      up.classList.add('hov');
      showUpgTip(up,e);
      return;
    }
    const ico=e.target.closest&&e.target.closest('.ab-ico, .ab-name, .ab-rh, .ab-unlock');
    if(ico){
      e.stopPropagation();
      const o=abOf(ico);
      if(!o)return;
      const btn=ico.matches('button')?ico:(o.scope?o.scope.querySelector('button'):null);
      if(!btn)return;
      if(tipPinned===btn){clearTipPin();hideTip();return}
      setTipPin(btn);
      showTip(o.ab,e,o.aid,btn);
    }
  });
  grid.addEventListener('focusin',e=>{
    const up=e.target.closest&&e.target.closest('.ab-up');
    if(up&&!tipPinned){up.classList.add('hov');showUpgTip(up,null);return}
    const ico=e.target.closest&&e.target.closest('.ab-ico, .ab-rh, .ab-unlock');
    if(ico&&!tipPinned){const o=abOf(ico);if(o)showTip(o.ab,null,o.aid,ico)}
  });
  grid.addEventListener('focusout',e=>{
    const from=e.target.closest&&e.target.closest('.ab-up, .ab-ico, .ab-rh, .ab-unlock');
    if(!from)return;
    if(from.classList.contains('ab-up'))from.classList.remove('hov');
    if(!tipPinned)hideTip();
  });
})();
// клик мимо закреплённой подсказки — закрыть
document.addEventListener('click',e=>{
  if(!tipPinned)return;
  if(e.target.closest&&e.target.closest('.ab-up, .ab-ico, .ab-name, .ab-rh, .ab-unlock')===tipPinned)return;
  clearTipPin();hideTip();
});
// на тач: тап мимо ромба/способности закрывает тултип
document.addEventListener('touchstart',e=>{
  if(e.target.closest&&e.target.closest('.ab-up, .ab-ico, .ab-name, .ab-rh, .ab-unlock'))return;
  clearTipPin();hideTip();
},{passive:true});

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

/* ---------- мелкие помощники UI ---------- */
function reveal(el,delay){
  if(!el||REDUCED_MOTION)return;
  el.classList.remove('reveal');void el.offsetWidth;
  el.style.animationDelay=(delay||0)+'ms';
  el.classList.add('reveal');
}
let toastTimer=null;
function toast(msg){
  const t=document.getElementById('toast');
  if(!t)return;
  t.textContent=msg;t.classList.add('on');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('on'),2100);
}
async function copyText(txt){
  try{
    if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(txt);return true}
  }catch(e){}
  try{
    const ta=document.createElement('textarea');
    ta.value=txt;ta.setAttribute('readonly','');
    ta.style.cssText='position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);ta.focus();ta.select();
    const ok=document.execCommand('copy');
    ta.remove();return ok;
  }catch(e){return false}
}
function flashBtn(btn,text,ms){
  if(!btn)return;
  const orig=btn.dataset.orig||btn.textContent;
  btn.dataset.orig=orig;btn.textContent=text;
  clearTimeout(btn._ft);
  btn._ft=setTimeout(()=>{btn.textContent=orig;delete btn.dataset.orig},ms||1500);
}

/* главный поиск: / фокусирует, Esc очищает, Enter открывает первого найденного */
const heroFilterEl=document.getElementById('heroFilter');
heroFilterEl.addEventListener('input',e=>filterHeroes(e.target.value));
heroFilterEl.addEventListener('keydown',e=>{
  if(e.key==='Enter'){const f=filterHeroes(e.target.value);if(f)selectHero(f.id,{scroll:true});e.target.blur()}
  else if(e.key==='Escape'){
    e.stopPropagation();
    if(e.target.value){e.target.value='';filterHeroes('')}else e.target.blur();
  }
});

/* ---------- модалки: общие функции ---------- */
let lastFocusBeforeModal=null;
function anyModalOpen(){return !document.getElementById('allHeroesModal').hidden||!document.getElementById('itemsModal').hidden}
function openModal(id,focusEl){
  lastFocusBeforeModal=document.activeElement;
  document.getElementById(id).hidden=false;
  document.body.classList.add('modal-open');
  hideTip();
  if(focusEl)setTimeout(()=>{try{focusEl.focus();if(focusEl.select)focusEl.select()}catch(e){}},30);
}
function closeModal(id){
  const m=document.getElementById(id);
  if(!m||m.hidden)return;
  if(id==='itemsModal'&&typeof closeImHeroMenu==='function')closeImHeroMenu();
  m.hidden=true;
  if(!anyModalOpen()){
    document.body.classList.remove('modal-open');
    if(lastFocusBeforeModal&&document.contains(lastFocusBeforeModal)){try{lastFocusBeforeModal.focus({preventScroll:true})}catch(e){}}
    lastFocusBeforeModal=null;
  }
}
function trapFocus(e,card){
  if(e.key!=='Tab')return;
  const f=[...card.querySelectorAll('button,a[href],input,select,summary,[tabindex]:not([tabindex="-1"])')].filter(el=>!el.disabled&&el.offsetParent!==null);
  if(!f.length)return;
  const first=f[0],last=f[f.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
}

/* ---------- все герои: сетка + поиск + роли + сортировка ---------- */
const ahState={role:'all',sort:'name',q:''};
let ahBuilt=false;
function buildAllHeroesUI(){
  if(ahBuilt)return;
  ahBuilt=true;
  const roles=document.getElementById('ahRoles');
  const defs=[['all','Все'],...HERO_TYPES.map(t=>[t,HERO_TYPE_RU[t]||t])];
  roles.innerHTML=defs.map(([k,label])=>`<button type="button" class="ah-role${k==='all'?' on':''}" data-role="${k}">${escapeHtml(label)}</button>`).join('');
  roles.addEventListener('click',e=>{
    const b=e.target.closest('.ah-role');
    if(!b)return;
    ahState.role=b.dataset.role;
    roles.querySelectorAll('.ah-role').forEach(x=>x.classList.toggle('on',x===b));
    renderAllHeroes();
  });
  const sort=document.getElementById('ahSort');
  sort.addEventListener('click',e=>{
    const b=e.target.closest('button[data-sort]');
    if(!b)return;
    ahState.sort=b.dataset.sort;
    sort.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));
    renderAllHeroes();
  });
  const search=document.getElementById('ahSearch');
  search.addEventListener('input',()=>{ahState.q=search.value;renderAllHeroes()});
  search.addEventListener('keydown',e=>{
    if(e.key==='Enter'){
      const first=document.querySelector('#ahGrid .ah-item');
      if(first)first.click();
    }else if(e.key==='ArrowDown'){
      const first=document.querySelector('#ahGrid .ah-item');
      if(first){e.preventDefault();first.focus()}
    }
  });
  const grid=document.getElementById('ahGrid');
  grid.addEventListener('keydown',e=>{
    if(!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key))return;
    const items=[...grid.querySelectorAll('.ah-item')];
    const i=items.indexOf(document.activeElement);
    if(i<0)return;
    e.preventDefault();
    // число колонок вычисляем по факту
    const cols=Math.max(1,Math.round(grid.clientWidth/Math.max(1,items[0].offsetWidth)));
    let n=i;
    if(e.key==='ArrowRight')n=Math.min(items.length-1,i+1);
    else if(e.key==='ArrowLeft')n=Math.max(0,i-1);
    else if(e.key==='ArrowDown')n=Math.min(items.length-1,i+cols);
    else n=Math.max(0,i-cols);
    if(items[n])items[n].focus();
  });
  document.getElementById('ahClose').onclick=()=>closeModal('allHeroesModal');
  document.getElementById('allHeroesModal').addEventListener('click',e=>{if(e.target.id==='allHeroesModal')closeModal('allHeroesModal')});
  document.getElementById('ahCard').addEventListener('keydown',e=>trapFocus(e,e.currentTarget));
}
function renderAllHeroes(){
  const grid=document.getElementById('ahGrid');
  if(!grid)return;
  const byHero=rankRowsCache.byHero;
  const q=ahState.q.trim().toLowerCase();
  let list=HEROES.filter(h=>heroMatch(h,q)&&(ahState.role==='all'||h.type===ahState.role));
  const sort=ahState.sort;
  if(sort==='pop'||sort==='wr'){
    if(!byHero){
      // статистика ещё грузится — покажем алфавит и перерисуем после загрузки
      loadRankRows().then(()=>refreshOpenOverlays()).catch(()=>{});
    }else{
      list=[...list].sort((a,b)=>{
        const sa=byHero.get(a.id)||{m:0,w:0},sb=byHero.get(b.id)||{m:0,w:0};
        if(sort==='pop')return sb.m-sa.m;
        return (sb.w/Math.max(1,sb.m))-(sa.w/Math.max(1,sa.m))||sb.m-sa.m;
      });
    }
  }else{
    list=[...list].sort((a,b)=>a.name.localeCompare(b.name,'ru'));
  }
  const total=HEROES.length;
  const cnt=document.getElementById('ahCount');
  if(cnt)cnt.textContent=list.length===total?total+' героев':list.length+' из '+total;
  if(!list.length){
    grid.innerHTML='<div class="ah-empty"><span class="empty-ic" aria-hidden="true">🔍</span><b>Ничего не нашлось</b><small>Попробуй другое имя или сбрось фильтр роли.</small></div>';
    return;
  }
  grid.innerHTML='';
  for(const h of list){
    const s=byHero&&byHero.get(h.id);
    const wrCls=s&&s.m?(s.w/Math.max(1,s.m)>0.5?'good':'bad'):'';
    const el=document.createElement('button');
    el.type='button';
    el.className='ah-item'+(h.id===currentHero?' active':'');
    el.dataset.id=h.id;
    el.style.setProperty('--chip-accent',h.accent||'#e8400d');
    el.setAttribute('aria-label','Открыть героя: '+h.name+(h.ru?' ('+h.ru+')':''));
    el.innerHTML=`<div class="chipimg"><img class="cbg" loading="lazy" draggable="false" src="${h.small||''}" alt=""><img class="cface" loading="lazy" draggable="false" src="${h.small||''}" alt=""></div>
      <div class="ah-name">${escapeHtml(h.name)}</div>
      <div class="ah-ru">${escapeHtml(h.ru||' ')}</div>
      <div class="ah-meta"><span class="ah-wr ${wrCls}">${s&&s.m?Math.round(100*s.w/s.m)+'% WR':'—'}</span><span class="ah-role-txt">${escapeHtml(h.typeRu||'')}</span></div>`;
    el.addEventListener('click',()=>{closeModal('allHeroesModal');selectHero(h.id,{scroll:true})});
    grid.appendChild(el);
  }
}
function openAllHeroes(){
  if(!document.getElementById('itemsModal').hidden)closeModal('itemsModal');
  buildAllHeroesUI();
  const search=document.getElementById('ahSearch');
  if(search.value!==ahState.q)search.value=ahState.q;
  renderAllHeroes();
  openModal('allHeroesModal',search);
  if(!rankRowsCache.byHero)loadRankRows().then(()=>refreshOpenOverlays()).catch(()=>{});
}

/* ---------- популярные предметы: карта «вклад в победу × время/цена покупки» ---------- */
const IM_GRADES={
  clearly_better:{c:'#34d399',cls:'strong',label:'Очень сильный предмет'},
  better:{c:'#4ade80',cls:'strong',label:'Сильный предмет'},
  unclear:{c:'#94a3b8',cls:'mid',label:'Спорный вклад'},
  worse:{c:'#fb923c',cls:'weak',label:'Слабый предмет'},
  clearly_worse:{c:'#f87171',cls:'weak',label:'Очень слабый предмет'}
};
const IM_TIER=['','I','II','III','IV','V'];
let popData=null,popLoading=null,popNw=null,popNwLoading=null,popMode='time',popPinned=null,popHover=null,popLayout=null,popToken=0,popResizeT=null;
/* выбранный герой в «Популярных предметах» (null = все герои) и его кэши: строки, средние души, тоталы матчей */
let popHero=null;
const popHeroCache={},popHeroLoading={},popHeroNw={},popHeroNwLoading={};
let popHeroTotals=null,popHeroTotalsLoading=null;

function popPlural(n){const m=n%10,d=n%100;if(m===1&&d!==11)return 'предмет';if(m>=2&&m<=4&&(d<10||d>=20))return 'предмета';return 'предметов'}
function popGrade(g,wpa){
  if(IM_GRADES[g])return IM_GRADES[g];
  return wpa>0.35?IM_GRADES.better:wpa<-0.35?IM_GRADES.worse:IM_GRADES.unclear;
}
function fmtWpa(v){return (v>0?'+':'')+v.toFixed(2)+' пункта'}
function fmtBuyTime(sec){
  const m=Math.floor(sec/60),s=sec%60;
  return m+':'+String(s).padStart(2,'0');
}
function popFetch(url){
  return fetch(url).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()});
}
async function loadPopularItems(force){
  if(popData&&!force)return popData;
  if(popLoading&&!force)return popLoading;
  if(!force){
    const c=cacheGet('pop_items_v2');
    if(c&&Array.isArray(c.rows)&&c.rows.length){popData=c;return c}
  }
  const job=(async()=>{
    const [wpa,st]=await Promise.all([
      popFetch(API+'/v1/analytics/item-wpa-stats?min_purchases=20'),
      popFetch(API+'/v1/analytics/item-stats?min_matches=20')
    ]);
    if(!Array.isArray(wpa)||!Array.isArray(st)||!wpa.length||!st.length)throw new Error('API вернул пустой список предметов');
    const wm=new Map(wpa.map(x=>[x.item_id,x]));
    const rows=[];
    for(const s of st){
      const w=wm.get(s.item_id);
      if(!w||typeof w.wpa!=='number'||!isFinite(w.wpa)||!ITEMS[s.item_id])continue;
      if(!isFinite(s.avg_buy_time_s)||!ITEMS[s.item_id].cost)continue;
      const num=x=>typeof x==='number'&&isFinite(x);
      rows.push({id:s.item_id,wpa:+w.wpa.toFixed(3),buy:Math.round(s.avg_buy_time_s),m:s.matches||0,wins:num(s.wins)?s.wins:0,p:w.purchases||0,g:w.grade||'unclear',wlow:num(w.wpa_low)?+w.wpa_low.toFixed(3):null,whigh:num(w.wpa_high)?+w.wpa_high.toFixed(3):null});
    }
    if(rows.length<5)throw new Error('Слишком мало предметов для графика');
    const d={rows,ts:Date.now()};
    cacheSet('pop_items_v2',d);
    popData=d;return d;
  })();
  popLoading=job;
  try{return await job}finally{if(popLoading===job)popLoading=null}
}
async function loadPopSouls(){
  if(popNw)return popNw;
  const c=cacheGet('pop_nw_v1');
  if(c&&c.byId&&Object.keys(c.byId).length){popNw=c.byId;return popNw}
  if(popNwLoading)return popNwLoading;
  const job=popFetch(API+'/v1/analytics/item-stats?min_matches=20&bucket=net_worth_by_5000').then(rows=>{
    if(!Array.isArray(rows)||!rows.length)throw new Error('API вернул пустой список');
    const agg={};
    for(const r of rows){
      const id=r.item_id,m=r.matches||0;
      if(!m)continue;
      const a=agg[id]||(agg[id]={s:0,n:0});
      a.s+=(r.bucket+2500)*m;a.n+=m;
    }
    const byId={};
    for(const id in agg)if(agg[id].n>0)byId[id]=Math.round(agg[id].s/agg[id].n);
    cacheSet('pop_nw_v1',{byId});
    popNw=byId;return byId;
  });
  popNwLoading=job;
  try{return await job}finally{if(popNwLoading===job)popNwLoading=null}
}
/* ---------- выбранный герой: его WPA, время покупки и популярность предметов ---------- */
function popHeroObj(id){return id==null?null:HEROES.find(h=>h.id===id)||null}
async function loadPopHeroTotals(){
  if(popHeroTotals)return popHeroTotals;
  const c=cacheGet('pop_hero_tot_v1');
  if(c&&c.byId&&Object.keys(c.byId).length){popHeroTotals=c.byId;return popHeroTotals}
  if(popHeroTotalsLoading)return popHeroTotalsLoading;
  const job=popFetch(API+'/v1/analytics/hero-stats?bucket=no_bucket').then(rows=>{
    if(!Array.isArray(rows)||!rows.length)throw new Error('API вернул пустой список героев');
    const byId={};
    for(const r of rows)if(r&&r.hero_id&&r.matches>0)byId[r.hero_id]=r.matches;
    cacheSet('pop_hero_tot_v1',{byId});
    popHeroTotals=byId;return byId;
  });
  popHeroTotalsLoading=job;
  try{return await job}finally{if(popHeroTotalsLoading===job)popHeroTotalsLoading=null}
}
/* строки героя: WPA среди его покупок, его время покупки, винрейт и как часто он берёт предмет (pick, % его матчей) */
async function loadPopHero(heroId,force){
  const hid=+heroId;
  if(popHeroCache[hid]&&!force)return popHeroCache[hid];
  if(popHeroLoading[hid]&&!force)return popHeroLoading[hid];
  if(!force){
    const c=cacheGet('pop_hero_v1_'+hid);
    if(c&&Array.isArray(c.rows)&&c.rows.length){popHeroCache[hid]=c;return c}
  }
  const job=(async()=>{
    const [wpa,st,totals]=await Promise.all([
      popFetch(API+'/v1/analytics/item-wpa-stats?min_purchases=20&hero_ids='+hid),
      popFetch(API+'/v1/analytics/item-stats?min_matches=20&hero_id='+hid),
      loadPopHeroTotals()
    ]);
    if(!Array.isArray(wpa)||!Array.isArray(st)||!wpa.length||!st.length)throw new Error('API вернул пустой список предметов');
    const wm=new Map(wpa.map(x=>[x.item_id,x]));
    const total=totals[hid]||0;
    const rows=[];
    for(const s of st){
      const w=wm.get(s.item_id);
      if(!w||typeof w.wpa!=='number'||!isFinite(w.wpa)||!ITEMS[s.item_id])continue;
      if(!isFinite(s.avg_buy_time_s)||!ITEMS[s.item_id].cost)continue;
      const num=x=>typeof x==='number'&&isFinite(x);
      rows.push({id:s.item_id,wpa:+w.wpa.toFixed(3),buy:Math.round(s.avg_buy_time_s),m:s.matches||0,wins:num(s.wins)?s.wins:0,p:w.purchases||0,g:w.grade||'unclear',
        wlow:num(w.wpa_low)?+w.wpa_low.toFixed(3):null,whigh:num(w.wpa_high)?+w.wpa_high.toFixed(3):null,
        pick:total>0?+((s.matches||0)/total*100).toFixed(3):null});
    }
    if(rows.length<5)throw new Error('У героя слишком мало данных для графика');
    const d={rows,total,ts:Date.now()};
    cacheSet('pop_hero_v1_'+hid,d);
    popHeroCache[hid]=d;return d;
  })();
  popHeroLoading[hid]=job;
  try{return await job}finally{if(popHeroLoading[hid]===job)delete popHeroLoading[hid]}
}
async function loadPopHeroSouls(heroId){
  const hid=+heroId;
  if(popHeroNw[hid])return popHeroNw[hid];
  const c=cacheGet('pop_hero_nw_'+hid);
  if(c&&c.byId&&Object.keys(c.byId).length){popHeroNw[hid]=c.byId;return popHeroNw[hid]}
  if(popHeroNwLoading[hid])return popHeroNwLoading[hid];
  const job=popFetch(API+'/v1/analytics/item-stats?min_matches=20&hero_id='+hid+'&bucket=net_worth_by_5000').then(rows=>{
    if(!Array.isArray(rows)||!rows.length)throw new Error('API вернул пустой список');
    const agg={};
    for(const r of rows){
      const id=r.item_id,m=r.matches||0;
      if(!m)continue;
      const a=agg[id]||(agg[id]={s:0,n:0});
      a.s+=(r.bucket+2500)*m;a.n+=m;
    }
    const byId={};
    for(const id in agg)if(agg[id].n>0)byId[id]=Math.round(agg[id].s/agg[id].n);
    cacheSet('pop_hero_nw_'+hid,{byId});
    popHeroNw[hid]=byId;return byId;
  });
  popHeroNwLoading[hid]=job;
  try{return await job}finally{if(popHeroNwLoading[hid]===job)delete popHeroNwLoading[hid]}
}
function imRows(){
  if(popHero!=null){
    const d=popHeroCache[popHero];
    return d?d.rows.filter(r=>ITEMS[r.id]):[];
  }
  return popData?popData.rows.filter(r=>ITEMS[r.id]):[];
}
function imSouls(r){
  if(popHero!=null){const n=popHeroNw[popHero];return (n&&n[r.id])||ITEMS[r.id].cost||0}
  return (popNw&&popNw[r.id])||ITEMS[r.id].cost||0;
}
/* как часто герой берёт предмет: проценты с разумной точностью для редких предметов */
function fmtPick(p){
  if(p==null||!isFinite(p))return '—';
  if(p>=10)return Math.round(p)+'%';
  if(p>=0.1)return (+p.toFixed(1))+'%';
  if(p>=0.01)return p.toFixed(2)+'%';
  return '<0.01%';
}
function markImChip(id,on){const c=document.querySelector('#imPop .im-pchip[data-id="'+id+'"]');if(c)c.classList.toggle('on',!!on)}
/* подсветка закреплённого предмета: рамка на маркере и на чипе подборки */
function paintImPin(){
  document.querySelectorAll('#imChart .im-item.pinned').forEach(el=>{if(popPinned==null||+el.dataset.id!==popPinned)el.classList.remove('pinned')});
  document.querySelectorAll('#imPop .im-pchip.pin').forEach(el=>{if(popPinned==null||+el.dataset.id!==popPinned)el.classList.remove('pin')});
  if(popPinned==null)return;
  const m=document.querySelector('#imChart .im-item[data-id="'+popPinned+'"]');if(m)m.classList.add('pinned');
  const c=document.querySelector('#imPop .im-pchip[data-id="'+popPinned+'"]');if(c)c.classList.add('pin');
}
/* «Часто берут» / «Почти не берут» у выбранного героя: верх и низ по доле его матчей с предметом */
function renderPopPops(rows,hero){
  const pop=document.getElementById('imPop');
  if(!pop)return;
  const withPick=hero&&rows?rows.filter(r=>typeof r.pick==='number'):[];
  if(!withPick.length){pop.hidden=true;pop.innerHTML='';return}
  const by=[...withPick].sort((a,b)=>b.pick-a.pick);
  const top=by.slice(0,5),rare=by.slice(-5).reverse();
  const chip=r=>{
    const it=ITEMS[r.id],gr=popGrade(r.g,r.wpa),pk=fmtPick(r.pick);
    return `<button type="button" class="im-pchip ${gr.cls}" data-id="${r.id}" title="${escapeHtml(it.name)} · ${pk} матчей ${escapeHtml(hero.name)} · WPA ${fmtWpa(r.wpa)}"><img src="${escapeHtml(it.img||'')}" alt="" loading="lazy" draggable="false"><span class="im-pchip-n">${escapeHtml(it.name)}</span><b>${pk}</b></button>`;
  };
  pop.innerHTML=`<div class="im-pop-row"><span class="im-pop-lbl top">Часто берут</span><div class="im-pops" role="group" aria-label="Самые популярные предметы: ${escapeHtml(hero.name)}">${top.map(chip).join('')}</div></div>
  <div class="im-pop-row"><span class="im-pop-lbl bot">Почти не берут</span><div class="im-pops" role="group" aria-label="Самые редкие предметы: ${escapeHtml(hero.name)}">${rare.map(chip).join('')}</div></div>`;
  pop.hidden=false;
  if(typeof sweepLoaded==='function')sweepLoaded();
}
function syncImMode(){
  const isTime=popMode==='time';
  const h=popHeroObj(popHero);
  const sub=document.getElementById('imSub');
  if(sub)sub.textContent=(h?h.name+' · ':'')+(isTime?'вклад в победу и среднее время покупки':'вклад в победу и средние души при покупке')+(innerWidth<760?' · листайте график вбок':'');
  const tg=document.getElementById('imMode');
  if(tg)[...tg.querySelectorAll('button')].forEach(b=>{
    const on=b.dataset.mode===popMode;
    b.classList.toggle('on',on);
    b.setAttribute('aria-pressed',on?'true':'false');
  });
  syncImHeroPick();
  const note=document.getElementById('imNote');
  const rowsNow=imRows();
  if(note&&(rowsNow.length||popData)){
    const n=rowsNow.length;
    if(h)note.textContent=n+' '+popPlural(n)+' · WPA — вклад в победу у '+h.name+' · '+(isTime?'время покупки у '+h.name:'души — средний нетворс у '+h.name)+' · данные за 30 дней';
    else note.textContent=n+' '+popPlural(n)+' · WPA — вклад в победу, процентные пункты · '+(isTime?'данные за 30 дней':'души — средний нетворс при покупке · данные за 30 дней');
  }
}
async function renderPopItems(force){
  const chart=document.getElementById('imChart');
  const foot=document.getElementById('imFoot');
  const pop=document.getElementById('imPop');
  const scroll=document.getElementById('imScroll');
  const token=++popToken;
  popPinned=null;popHover=null;popLayout=null;
  if(pop)pop.hidden=true;
  foot.hidden=true;
  chart.style.width='';chart.style.height='';
  syncImMode();
  const hero=popHeroObj(popHero);
  chart.innerHTML='<div class="im-state"><div class="im-spinner" aria-hidden="true"></div><b>Загружаем статистику предметов…</b><small>'+(hero?escapeHtml(hero.name)+' · вклад предметов в победу и время покупки по его матчам за 30 дней':'Винрейт-вклад и время покупки из матчей за последние 30 дней')+'</small></div>';
  try{
    if(hero)await loadPopHero(hero.id,force);else await loadPopularItems(force);
    if(token!==popToken||document.getElementById('itemsModal').hidden)return;
    let rows=imRows();
    if(!rows.length)throw new Error('Нет данных о предметах');
    const needSouls=popMode==='souls'&&(hero?!popHeroNw[hero.id]:!popNw);
    if(needSouls){
      chart.innerHTML='<div class="im-state"><div class="im-spinner" aria-hidden="true"></div><b>Считаем средние души покупки…</b><small>Запрашиваем распределение покупок по силе души</small></div>';
      const ok=await (hero?loadPopHeroSouls(hero.id):loadPopSouls()).then(()=>true).catch(()=>false);
      if(token!==popToken||document.getElementById('itemsModal').hidden)return;
      if(!ok){popMode='time';toast('Не удалось загрузить средние души — показано время покупки')}
      rows=imRows();
    }
    foot.hidden=false;
    scroll.scrollLeft=0;scroll.scrollTop=0;
    renderPopPops(rows,hero);
    drawPopChart(rows);
    syncImMode();
  }catch(e){
    if(token!==popToken)return;
    const emsg=e&&e.message?e.message:'';
    chart.innerHTML='<div class="im-state im-error"><b>Не удалось загрузить статистику предметов</b><small>'+escapeHtml(/^HTTP \d+/.test(emsg)?emsg:'Проверьте соединение и попробуйте ещё раз')+'</small><button type="button" class="cta ghost" id="imRetry">Повторить</button></div>';
    const b=document.getElementById('imRetry');
    if(b)b.onclick=()=>renderPopItems(true);
  }
}
function popMarkerSize(w,h){
  if(w<720)return h>=470?26:h>=420?24:22;
  if(w<800)return h>=470?28:h>=420?26:24;
  if(w<870)return h>=470?30:h>=420?28:26;
  if(w<1000)return h>=470?32:h>=420?30:28;
  if(w<1100)return h>=420?32:30;
  return 32;
}
function packPopPoints(pts,L,T,plotW,plotH,size,zones){
  const step=size+3;
  const minX=L+size/2+2,maxX=L+plotW-size/2-2,minY=T+size/2+2,maxY=T+plotH-size/2-2;
  const clampX=x=>Math.max(minX,Math.min(maxX,x)),clampY=y=>Math.max(minY,Math.min(maxY,y));
  const fits=(x,y)=>{
    for(let i=0;i<zones.length;i++){
      const z=zones[i];
      if(x+size/2>z.l&&x-size/2<z.r&&y+size/2>z.t&&y-size/2<z.b)return false;
    }
    for(let i=0;i<pts.length;i++){
      const q=pts[i];
      if(q.done&&Math.abs(q.x-x)<step&&Math.abs(q.y-y)<step)return false;
    }
    return true;
  };
  for(const p of pts){
    p.crowd=0;
    for(const q of pts)if(q!==p&&Math.abs(q.tx-p.tx)<step*2&&Math.abs(q.ty-p.ty)<step*2)p.crowd++;
  }
  const order=[...pts].sort((a,b)=>a.crowd-b.crowd||a.i-b.i);
  for(const p of order){
    let bx=p.tx,by=p.ty;
    if(!fits(bx,by)){
      let found=false;
      for(let r=2;r<=460&&!found;r+=2){
        const n=Math.max(12,Math.round(2*Math.PI*r/5));
        for(let k=0;k<n;k++){
          const a=2*Math.PI*k/n;
          const x=clampX(p.tx+Math.cos(a)*r),y=clampY(p.ty+Math.sin(a)*r);
          if(fits(x,y)){bx=x;by=y;found=true;break}
        }
      }
      if(!found){
        // плотная раскладка: ближайшее свободное место в сетке по всей области графика
        const fine=4;
        let bd=Infinity;
        for(let y=minY;y<=maxY;y+=fine){
          for(let x=minX;x<=maxX;x+=fine){
            const d=(x-p.tx)*(x-p.tx)+(y-p.ty)*(y-p.ty);
            if(d<bd&&fits(x,y)){bd=d;bx=x;by=y;found=true}
          }
        }
      }
    }
    p.x=bx;p.y=by;p.done=true;
  }
}
function drawPopChart(rows){
  const chart=document.getElementById('imChart');
  const scroll=document.getElementById('imScroll');
  const card=document.getElementById('imCard');
  const full=card.classList.contains('full');
  const narrow=window.innerWidth<760;
  const popEl=document.getElementById('imPop');
  const extra=(popEl&&!popEl.hidden)?Math.max(0,popEl.offsetHeight+8):0;
  const w=Math.max(scroll.clientWidth||0,narrow?900:640);
  let h;
  if(full)h=Math.max(scroll.clientHeight||0,420);
  else if(narrow)h=Math.max(420,Math.min(600,window.innerHeight-250-extra));
  else{
    const avail=Math.max(340,window.innerHeight-32-180-extra);
    h=Math.min(avail,Math.min(620,Math.max(470,Math.round(w*0.52))));
  }
  chart.style.width=w+'px';chart.style.height=h+'px';
  const heroNow=popHeroObj(popHero);
  chart.setAttribute('aria-label','График предметов: вклад в победу и '+(popMode==='time'?'время покупки':'души')+' — '+(heroNow?'герой '+heroNow.name:'все герои'));
  const L=60,R=18,T=22,B=56;
  const plotW=Math.max(100,w-L-R),plotH=Math.max(100,h-T-B);
  const size=popMarkerSize(w,h);
  const isTime=popMode==='time';
  const xVal=isTime?(r=>r.buy/60):(r=>imSouls(r));
  let xMax,xTicks,xFmt,xTitle;
  if(isTime){
    const maxM=Math.max(...rows.map(r=>r.buy/60));
    xMax=Math.max(10,Math.ceil(maxM/5)*5);
    const xStep=Math.max(5,Math.ceil((xMax/8)/5)*5);
    xTicks=[];for(let v=xStep;v<=xMax+1e-6;v+=xStep)xTicks.push(+v.toFixed(1));
    xFmt=v=>String(+v.toFixed(1)).replace('.',',')+'м';
    xTitle='Среднее время покупки (минуты)';
  }else{
    const maxC=Math.max(...rows.map(r=>imSouls(r)));
    xMax=Math.max(5000,Math.ceil(maxC/5000)*5000);
    const xStep=Math.max(5000,Math.ceil((xMax/6)/5000)*5000);
    xTicks=[];for(let v=xStep;v<=xMax+1e-6;v+=xStep)xTicks.push(v);
    xFmt=v=>String(+(v/1000).toFixed(1)).replace('.',',')+'к';
    xTitle='Средние души при покупке';
  }
  const wpas=rows.map(r=>r.wpa);
  const mn=Math.min(...wpas),mx=Math.max(...wpas);
  const padY=Math.max(0.35,(mx-mn)*0.08);
  let yMin=mn-padY,yMax=mx+padY;
  const range=yMax-yMin;
  const yStep=[0.5,1,2,5].find(s=>range/s<=7.5)||5;
  yMin=Math.floor(yMin/yStep)*yStep;
  yMax=Math.ceil(yMax/yStep)*yStep;
  if(yMin>=0&&mn<0)yMin=-yStep;
  if(yMax<=0&&mx>0)yMax=yStep;
  const yTicks=[];
  for(let v=yMin;v<=yMax+yStep*0.001;v+=yStep)yTicks.push(+v.toFixed(4));
  const yFmt=v=>(Math.abs(v)<1e-9?'0':(Number.isInteger(v)?String(v):String(+v.toFixed(1))));
  const sx=v=>L+(v/xMax)*plotW;
  const sy=v=>T+(1-(v-yMin)/(yMax-yMin))*plotH;
  let g='';
  for(const v of xTicks){
    const x=sx(v).toFixed(1);
    g+=`<line x1="${x}" y1="${T}" x2="${x}" y2="${T+plotH}" class="im-gridline"/>`;
  }
  for(const v of yTicks){
    if(Math.abs(v)<1e-9)continue;
    const y=sy(v).toFixed(1);
    g+=`<line x1="${L}" y1="${y}" x2="${L+plotW}" y2="${y}" class="im-gridline"/>`;
  }
  const y0=sy(0).toFixed(1);
  g+=`<line x1="${L}" y1="${y0}" x2="${L+plotW}" y2="${y0}" class="im-zeroline"/>`;
  for(const v of xTicks){
    g+=`<text x="${sx(v).toFixed(1)}" y="${T+plotH+20}" text-anchor="middle" class="im-tick">${xFmt(v)}</text>`;
  }
  for(const v of yTicks){
    g+=`<text x="${L-9}" y="${(sy(v)+4).toFixed(1)}" text-anchor="end" class="im-tick im-tick-y">${yFmt(v)}</text>`;
  }
  const cy=T+plotH/2;
  g+=`<text x="15" y="${cy}" transform="rotate(-90 15 ${cy})" text-anchor="middle" class="im-axis-title">Вклад в победу (процентные пункты)</text>`;
  g+=`<text x="${L+plotW/2}" y="${h-10}" text-anchor="middle" class="im-axis-title">${xTitle}</text>`;
  chart.innerHTML='';
  chart.insertAdjacentHTML('beforeend',`<div class="im-plot-bg" style="left:${L}px;top:${T}px;width:${plotW}px;height:${plotH}px"></div><svg class="im-grid" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${g}</svg>`);
  const quads=`<div class="im-quad tl" style="left:${L+12}px;top:${T+10}px">Сильные в ранней игре</div><div class="im-quad tr" style="right:${R+12}px;top:${T+10}px">Сильные в поздней игре</div><div class="im-quad bl" style="left:${L+12}px;top:${T+plotH-25}px">Слабые в ранней игре</div><div class="im-quad br" style="right:${R+12}px;top:${T+plotH-25}px">Слабые в поздней игре</div>`;
  chart.insertAdjacentHTML('beforeend',quads);
  const zones=[...chart.querySelectorAll('.im-quad')].map(el=>({l:el.offsetLeft-5,r:el.offsetLeft+el.offsetWidth+5,t:el.offsetTop-4,b:el.offsetTop+el.offsetHeight+4}));
  const pts=rows.map((r,i)=>{
    const tx=Math.max(L+size/2+2,Math.min(L+plotW-size/2-2,sx(xVal(r))));
    const ty=Math.max(T+size/2+2,Math.min(T+plotH-size/2-2,sy(r.wpa)));
    return {r,i,tx,ty,x:tx,y:ty,done:false,crowd:0};
  });
  packPopPoints(pts,L,T,plotW,plotH,size,zones);
  const ordered=[...pts].sort((a,b)=>a.x-b.x);
  ordered.forEach((p,k)=>{p.k=k});
  const frag=document.createDocumentFragment();
  for(const p of pts){
    const it=ITEMS[p.r.id],gr=popGrade(p.r.g,p.r.wpa);
    const el=document.createElement('div');
    el.className='im-item '+gr.cls;
    el.dataset.id=p.r.id;
    el.setAttribute('role','button');
    el.setAttribute('tabindex','-1');
    el.setAttribute('aria-label',`${it.name}: вклад ${fmtWpa(p.r.wpa)}, покупка в среднем ${fmtBuyTime(p.r.buy)}`);
    el.style.cssText=`left:${(p.x-size/2).toFixed(1)}px;top:${(p.y-size/2).toFixed(1)}px;width:${size}px;height:${size}px;--i:${p.k}`;
    el.innerHTML=`<img src="${escapeHtml(it.img||'')}" alt="" loading="lazy" draggable="false">`;
    el.addEventListener('mouseenter',()=>{popHover=p.r.id;showImTip(p.r.id);markImChip(p.r.id,true)});
    el.addEventListener('mouseleave',()=>{if(popHover===p.r.id)popHover=null;markImChip(p.r.id,false);if(popPinned!=null)showImTip(popPinned);else hideImTip()});
    el.addEventListener('click',e=>{
      e.stopPropagation();
      if(popPinned===p.r.id){popPinned=null;if(popHover)showImTip(popHover);else hideImTip()}
      else{popPinned=p.r.id;showImTip(popPinned)}
    });
    frag.appendChild(el);
  }
  chart.appendChild(frag);
  chart.insertAdjacentHTML('beforeend','<div class="im-tip" id="imTip" hidden></div>');
  popLayout={pts,w,h,L,T,plotW,plotH,size};
  if(popPinned&&!pts.some(p=>p.r.id===popPinned))popPinned=null;
  paintImPin();
}
function showImTip(id){
  const lay=popLayout,tip=document.getElementById('imTip');
  if(!lay||!tip)return;
  const p=lay.pts.find(x=>x.r.id===id);
  if(!p)return;
  const r=p.r,it=ITEMS[id],gr=popGrade(r.g,r.wpa);
  const meta=[it.tier?'Тир '+(IM_TIER[it.tier]||it.tier):'',SLOT_RU[it.slot]||'',it.cost?Number(it.cost).toLocaleString('ru-RU')+' душ':''].filter(Boolean).join(' · ');
  const hasCI=typeof r.wlow==='number'&&typeof r.whigh==='number';
  const wr=(r.m&&r.wins>0&&r.wins<=r.m)?(r.wins/r.m*100):null;
  tip.innerHTML=`<div class="im-tip-head"><span class="im-tip-ico ${gr.cls}"><img src="${escapeHtml(it.img||'')}" alt=""></span><div class="im-tip-name"><b>${escapeHtml(it.name)}</b><small>${escapeHtml(meta)}</small></div></div>
  <div class="im-tip-grid">
    <div class="im-tip-main"><span>Вклад в победу (WPA)</span><b class="im-tip-wpa ${gr.cls}">${fmtWpa(r.wpa)}</b></div>
    ${hasCI?`<div><span>Доверительный интервал</span><b>${r.wlow.toFixed(2)}…${r.whigh.toFixed(2)} <small>пункта</small></b></div>`:''}
    ${wr!=null?`<div><span>Винрейт предмета</span><b>${wr.toFixed(1)}%</b></div>`:''}
    ${popHero!=null&&typeof r.pick==='number'?`<div><span>Пикрейт у героя</span><b>${fmtPick(r.pick)} <small>матчей</small></b></div>`:''}
    <div><span>Среднее время покупки</span><b>${fmtBuyTime(r.buy)} <small>· ${(r.buy/60).toFixed(1)} мин</small></b></div>
    <div><span>Покупок</span><b>${fmtMatches(r.p)}</b></div>
    <div><span>Матчей</span><b>${fmtMatches(r.m)}</b></div>
  </div>
  <div class="im-tip-grade ${gr.cls}">${gr.label}${hasCI?' · '+(r.wlow>0||r.whigh<0?'интервал вне нуля':'интервал включает ноль'):''}</div>`;
  tip.hidden=false;
  const tw=tip.offsetWidth||270,th=tip.offsetHeight||150;
  const sc=document.getElementById('imScroll');
  const viewL=sc?sc.scrollLeft:0,viewR=viewL+(sc?sc.clientWidth:lay.w);
  const edge=8;
  let left=p.x+lay.size/2+8,top=p.y-th/2;
  if(left+tw>viewR-edge)left=p.x-lay.size/2-edge-tw;
  if(left<viewL+edge)left=Math.max(viewL+edge,Math.min(viewR-tw-edge,p.x-tw/2));
  if(left+tw>viewR-edge)left=Math.max(viewL+edge,viewR-tw-edge);
  left=Math.max(edge,Math.min(Math.max(edge,lay.w-tw-edge),left));
  top=Math.max(lay.T+4,Math.min(lay.h-56-th,top));
  if(top<edge)top=edge;
  tip.style.left=Math.round(left)+'px';
  tip.style.top=Math.round(top)+'px';
  paintImPin();
}
function hideImTip(){const t=document.getElementById('imTip');if(t)t.hidden=true;paintImPin()}
function exitImFull(){
  const card=document.getElementById('imCard'),btn=document.getElementById('imFull');
  if(!card||!btn)return;
  card.classList.remove('full');
  btn.setAttribute('aria-pressed','false');btn.title='Во весь экран';btn.setAttribute('aria-label','Развернуть на весь экран');
}
const IM_ALL_ICON='<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><circle cx="4" cy="4" r="1.8"/><circle cx="10" cy="4" r="1.8"/><circle cx="4" cy="10" r="1.8"/><circle cx="10" cy="10" r="1.8"/></svg>';
function imHeroIcon(h){
  // круг с мини-иконкой героя; фон подкрашен акцентным цветом героя
  return `<span class="im-hico${h?'':' all'}"${h?' style="--hc:'+escapeHtml(h.accent||'#8b96a4')+'"':''}>${h?(h.small?`<img src="${escapeHtml(h.small)}" alt="">`:''):IM_ALL_ICON}</span>`;
}
function fillImHeroes(){
  const menu=document.getElementById('imHeroMenu');
  if(!menu||menu.children.length)return;
  menu.innerHTML=`<button type="button" class="im-hopt" role="option" aria-selected="false" data-id="">${imHeroIcon(null)}<span class="im-hn">Все герои</span></button>`+
    HEROES.map(h=>`<button type="button" class="im-hopt" role="option" aria-selected="false" data-id="${h.id}" title="${escapeHtml(h.ru?h.name+' · '+h.ru:h.name)}">${imHeroIcon(h)}<span class="im-hn">${escapeHtml(h.name)}</span></button>`).join('');
}
function syncImHeroPick(){
  const h=popHeroObj(popHero);
  const btn=document.getElementById('imHeroBtn');
  if(!btn)return;
  const lbl=document.getElementById('imHeroLbl');
  if(lbl)lbl.textContent=h?h.name:'Все герои';
  const ico=document.getElementById('imHeroIco');
  if(ico){const par=ico.parentNode;ico.outerHTML=imHeroIcon(h);const n=par?par.querySelector('.im-hico'):null;if(n)n.id='imHeroIco'}
  btn.title=h?'Герой: '+h.name:'Герой: все герои';
  const menu=document.getElementById('imHeroMenu');
  if(menu)[...menu.querySelectorAll('.im-hopt')].forEach(o=>{
    const on=(o.dataset.id||'')===(h?String(h.id):'');
    o.classList.toggle('on',on);o.setAttribute('aria-selected',on?'true':'false');
  });
}
function imHeroMenuOpen(){const m=document.getElementById('imHeroMenu');return !!(m&&!m.hidden)}
function openImHeroMenu(){
  fillImHeroes();
  const m=document.getElementById('imHeroMenu'),b=document.getElementById('imHeroBtn');
  if(!m||!b)return;
  syncImHeroPick();
  m.hidden=false;b.setAttribute('aria-expanded','true');
  const on=m.querySelector('.im-hopt.on');
  if(on){try{on.scrollIntoView({block:'nearest'})}catch(e){};try{on.focus({preventScroll:true})}catch(e){}}
}
function closeImHeroMenu(refocus){
  const m=document.getElementById('imHeroMenu'),b=document.getElementById('imHeroBtn');
  if(!m||m.hidden)return;
  m.hidden=true;if(b)b.setAttribute('aria-expanded','false');
  if(refocus&&b){try{b.focus({preventScroll:true})}catch(e){}}
}
function setPopHero(id){
  id=id==null||id===''?null:+id;
  closeImHeroMenu();
  if(popHero===id){syncImHeroPick();return}
  popHero=id;popPinned=null;popHover=null;hideImTip();
  syncImHeroPick();
  const pop=document.getElementById('imPop');if(pop)pop.hidden=true;
  renderPopItems(false);
}

function openItemsModal(){
  if(!document.getElementById('allHeroesModal').hidden)closeModal('allHeroesModal');
  fillImHeroes();
  syncImHeroPick();
  closeImHeroMenu();
  exitImFull();
  openModal('itemsModal',document.getElementById('imClose'));
  renderPopItems(false);
}
async function setPopMode(m){
  if(popMode===m)return;
  const prev=popMode;
  popMode=m;popPinned=null;popHover=null;hideImTip();
  syncImMode();
  if(document.getElementById('itemsModal').hidden||!popLayout)return;
  const hero=popHeroObj(popHero);
  const needSouls=m==='souls'&&(hero?!popHeroNw[hero.id]:!popNw);
  if(needSouls){
    const chart=document.getElementById('imChart');
    const token=++popToken;
    chart.innerHTML='<div class="im-state"><div class="im-spinner" aria-hidden="true"></div><b>Считаем средние души покупки…</b><small>Запрашиваем распределение покупок по силе души</small></div>';
    try{await (hero?loadPopHeroSouls(hero.id):loadPopSouls())}catch(e){
      if(token!==popToken)return;
      popMode=prev;syncImMode();
      toast('Не удалось загрузить средние души — попробуйте ещё раз');
      const rows=imRows();if(rows.length)drawPopChart(rows);
      return;
    }
    if(token!==popToken||document.getElementById('itemsModal').hidden)return;
  }
  const rows=imRows();
  if(rows.length)drawPopChart(rows);
}
function toggleImFull(){
  const card=document.getElementById('imCard');
  const btn=document.getElementById('imFull');
  const on=!card.classList.contains('full');
  card.classList.toggle('full',on);
  btn.setAttribute('aria-pressed',on?'true':'false');
  btn.title=on?'Свернуть':'Во весь экран';
  btn.setAttribute('aria-label',on?'Свернуть':'Развернуть на весь экран');
  popPinned=null;popHover=null;hideImTip();
  requestAnimationFrame(()=>{
    if(document.getElementById('itemsModal').hidden||!popLayout)return;
    const rows=imRows();
    if(rows.length)drawPopChart(rows);
  });
}
function refreshOpenOverlays(){
  if(!document.getElementById('allHeroesModal').hidden)renderAllHeroes();
}

/* ---------- ссылки на разделы, липкая навигация, скроллспай ---------- */
function scrollToSec(sec,smooth){
  if(!sec)return;
  const el=document.getElementById(SEC[sec]||sec);
  if(!el)return;
  currentSec=SEC[sec]?sec:currentSec;
  el.scrollIntoView({behavior:smooth===false||REDUCED_MOTION?'auto':'smooth',block:'start'});
  writeHash(currentHero,currentBuild?currentBuild.hero_build.hero_build_id:null,currentSec,'replace');
}
function setActiveNav(sec){
  const nav=document.getElementById('mhNav');
  if(!nav)return;
  nav.querySelectorAll('.mh-link').forEach(l=>l.classList.toggle('active',l.dataset.sec===sec));
  const act=nav.querySelector('.mh-link.active');
  if(act&&nav.scrollWidth>nav.clientWidth){try{act.scrollIntoView({block:'nearest',inline:'nearest'})}catch(e){}}
}
(function(){
  const nav=document.getElementById('mhNav');
  nav.addEventListener('click',e=>{
    const b=e.target.closest('.mh-link');
    if(!b)return;
    const sec=b.dataset.sec;
    if(!sec||!SEC[sec])return;
    scrollToSec(sec,true);
    setActiveNav(sec);
  });
})();
let spyQueued=false;
addEventListener('scroll',()=>{
  if(spyQueued)return;
  spyQueued=true;
  requestAnimationFrame(()=>{
    spyQueued=false;
    const mh=document.getElementById('miniHead');
    if(!mh||!mh.classList.contains('show'))return;
    const line=150;
    let cur=null,bestTop=-Infinity;
    // активен раздел, который начался последним из уже пройденных линию чтения
    for(const name of Object.keys(SEC)){
      const el=document.getElementById(SEC[name]);
      if(!el||el.offsetParent===null)continue;
      const top=el.getBoundingClientRect().top;
      if(top<=line&&top>bestTop){bestTop=top;cur=name}
    }
    setActiveNav(cur);
  });
},{passive:true});

/* ---------- горячие клавиши и popstate ---------- */
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(!document.getElementById('allHeroesModal').hidden){e.preventDefault();closeModal('allHeroesModal');return}
    if(!document.getElementById('itemsModal').hidden){
      e.preventDefault();
      if(imHeroMenuOpen()){closeImHeroMenu(true);return}
      closeModal('itemsModal');return;
    }
    const ri=document.getElementById('rankInfo');if(ri&&ri.open)ri.open=false;
    closeBpicker();
    return;
  }
  if(e.ctrlKey||e.metaKey){
    if((e.key||'').toLowerCase()==='k'){e.preventDefault();openAllHeroes();return}
    return;
  }
  if(e.altKey)return;
  const t=e.target;
  const inField=t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable);
  // '/' — фокус в поиск героя
  if(e.key==='/'&&!inField&&!anyModalOpen()){e.preventDefault();heroFilterEl.focus();heroFilterEl.select()}
});
addEventListener('popstate',()=>{
  const hp=hashParams();
  if(hp.hero&&hp.hero!==currentHero&&HEROES&&HEROES.some(h=>h.id===hp.hero)){
    selectHero(hp.hero,{fromHash:true,build:hp.build||null});
  }else if(hp.hero===currentHero){
    if(hp.build&&heroBuilds.length){
      const b=heroBuilds.find(x=>x.hero_build.hero_build_id===hp.build);
      if(b&&b!==currentBuild)renderBuild(b);
    }
    if(hp.sec&&SEC[hp.sec]){currentSec=hp.sec;scrollToSec(hp.sec,true)}
  }
});

/* ---------- тренд винрейта героя (дневные снимки в data/hero-trend.json) ---------- */
const TREND_URL='data/hero-trend.json';
const TREND_DAYS=30;       // сколько дней показывать на мини-графике
let trendData=null,trendPromise=null;
function loadHeroTrend(){
  if(trendPromise)return trendPromise;
  trendPromise=fetch(TREND_URL,{cache:'no-cache'}).then(r=>{
    if(!r.ok)throw new Error('HTTP '+r.status);
    return r.json();
  }).then(j=>{
    if(!j||j.v!==1||!Array.isArray(j.days)||!j.heroes||typeof j.heroes!=='object')throw new Error('плохой формат');
    trendData=j;
    if(currentHero)applyHeroTrend(currentHero);
    return j;
  }).catch(()=>{trendPromise=null;return null});
  return trendPromise;
}
function trendCompleteDays(days){
  // сегодняшний (неполный) UTC-день не учитываем: сравниваем только полные сутки
  const today=new Date().toISOString().slice(0,10);
  let n=days.length;
  while(n>0&&days[n-1]>=today)n--;
  return n;
}
function trendFromRow(arr,days){
  const n=trendCompleteDays(days);
  if(!Array.isArray(arr)||arr.length<days.length*2||n<14)return null;
  const W=new Array(n),M=new Array(n);
  for(let i=0;i<n;i++){W[i]=+arr[i*2]||0;M[i]=+arr[i*2+1]||0;}
  const sum=(a,i0,i1)=>{let s=0;for(let i=Math.max(0,i0);i<=i1;i++)s+=a[i];return s};
  const winIn=(i0,i1)=>{const m=sum(M,i0,i1);return m>0?{wr:sum(W,i0,i1)/m*100,m}:null};
  const cur=winIn(n-7,n-1),prev=winIn(n-14,n-8);
  if(!cur||!prev)return null;
  const pts=[];
  for(let i=Math.max(6,n-TREND_DAYS);i<n;i++){
    const x=winIn(i-6,i);
    if(x)pts.push({day:days[i],wr:x.wr});
  }
  if(pts.length<5)return null;
  return {delta:cur.wr-prev.wr,cur:cur.wr,prev:prev.wr,pts,completeDays:n};
}
function trendSparkSvg(pts,w,h){
  const vals=pts.map(p=>p.wr);
  const mn=Math.min(...vals),mx=Math.max(...vals);
  const pad=Math.max(0.12,(mx-mn)*0.14);
  const lo=mn-pad,hi=mx+pad,n=pts.length;
  const X=i=>2+(w-5)*(i/(n-1));
  const Y=v=>2.5+(h-5)*(1-(v-lo)/(hi-lo));
  const line=pts.map((p,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(p.wr).toFixed(1)).join(' ');
  const area=line+` L${X(n-1).toFixed(1)} ${(h-0.5).toFixed(1)} L${X(0).toFixed(1)} ${(h-0.5).toFixed(1)} Z`;
  const lx=X(n-1).toFixed(1),ly=Y(pts[n-1].wr).toFixed(1);
  return `<svg class="tr-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path class="tr-area" d="${area}"/><path class="tr-line" d="${line}"/><circle class="tr-dot" cx="${lx}" cy="${ly}" r="2.1"/></svg>`;
}
function renderHeroTrend(heroId){
  const el=document.getElementById('heroTrend');
  if(!el)return;
  el.style.display='none';
  el.dataset.hero=String(heroId);
  if(trendData){applyHeroTrend(heroId);return}
  if(!trendPromise)loadHeroTrend();
}
function applyHeroTrend(heroId){
  const el=document.getElementById('heroTrend');
  if(!el||currentHero!==heroId||el.dataset.hero!==String(heroId))return;
  const arr=trendData&&trendData.heroes?trendData.heroes[heroId]:null;
  const t=arr?trendFromRow(arr,trendData.days):null;
  if(!t){el.style.display='none';return}
  const d=t.delta;
  const up=d>0.05,down=d<-0.05;
  const cls=up?'up':down?'down':'flat';
  const arrow=up?'↑':down?'↓':'→';
  const abs=Math.abs(d).toFixed(1);
  const signed=up?'+'+abs+' пункта за неделю':down?'-'+abs+' пункта за неделю':'0.0 пункта за неделю';
  const fmtW=v=>v.toFixed(1)+'%';
  const title=(up||down)
    ? `Винрейт за 7 дней: ${fmtW(t.cur)} · неделей ранее: ${fmtW(t.prev)} (${d>0?'+':''}${d.toFixed(1)} пункта)`
    : `Винрейт почти не изменился: ${fmtW(t.cur)} за 7 дней против ${fmtW(t.prev)} неделей ранее`;
  el.className='hwr trend '+cls;
  el.innerHTML=trendSparkSvg(t.pts,62,22)+`<span class="tr-val">${arrow} ${signed}</span>`;
  el.title=title+' · по всем рангам · график: скользящий винрейт за 7 дней, последние '+t.pts.length+' дн.';
  el.setAttribute('aria-label','Тренд винрейта: '+title);
  el.style.display='inline-flex';
}

/* ---------- инициализация UI-обвязки (после загрузки героев) ---------- */
function initUI(){
  // шапка: все герои / популярные предметы
  document.getElementById('allHeroesBtn').onclick=openAllHeroes;
  document.getElementById('itemsBtn').onclick=openItemsModal;
  document.getElementById('imClose').onclick=()=>closeModal('itemsModal');
  document.getElementById('itemsModal').addEventListener('click',e=>{if(e.target.id==='itemsModal')closeModal('itemsModal')});
  document.getElementById('imCard').addEventListener('keydown',e=>trapFocus(e,e.currentTarget));
  document.getElementById('imFull').onclick=toggleImFull;
  document.getElementById('imMode').addEventListener('click',e=>{const b=e.target.closest('button[data-mode]');if(b)setPopMode(b.dataset.mode)});
  document.getElementById('imHeroBtn').onclick=e=>{
    e.stopPropagation();
    if(imHeroMenuOpen())closeImHeroMenu();else openImHeroMenu();
  };
  document.getElementById('imHeroMenu').addEventListener('click',e=>{
    const o=e.target.closest&&e.target.closest('.im-hopt');if(!o)return;
    e.stopPropagation();
    setPopHero(o.dataset.id||null);
  });
  document.getElementById('imHeroMenu').addEventListener('keydown',e=>{
    const opts=[...e.currentTarget.querySelectorAll('.im-hopt')];
    if(!opts.length)return;
    const i=opts.indexOf(document.activeElement);
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      const to=((i<0?(e.key==='ArrowDown'?-1:0):i)+(e.key==='ArrowDown'?1:-1)+opts.length)%opts.length;
      opts[to].focus();
    }else if(e.key==='Home'||e.key==='End'){
      e.preventDefault();const to=e.key==='Home'?0:opts.length-1;opts[to].focus();
    }
  });

  document.getElementById('imPop').addEventListener('mouseover',e=>{
    const c=e.target.closest&&e.target.closest('.im-pchip');if(!c)return;
    const id=+c.dataset.id;
    if(popPinned!=null&&popPinned!==id)return;
    c.classList.add('on');
    const m=document.querySelector('#imChart .im-item[data-id="'+id+'"]');if(m)m.classList.add('hot');
    showImTip(id);
  });
  document.getElementById('imPop').addEventListener('mouseout',e=>{
    const c=e.target.closest&&e.target.closest('.im-pchip');if(!c)return;
    if(e.relatedTarget&&c.contains(e.relatedTarget))return;
    c.classList.remove('on');
    const m=document.querySelector('#imChart .im-item[data-id="'+c.dataset.id+'"]');if(m)m.classList.remove('hot');
    if(popPinned!=null)showImTip(popPinned);else hideImTip();
  });
  document.getElementById('imPop').addEventListener('click',e=>{
    const c=e.target.closest&&e.target.closest('.im-pchip');if(!c)return;
    e.stopPropagation();
    const id=+c.dataset.id;
    if(popPinned===id){popPinned=null;hideImTip()}
    else{popPinned=id;showImTip(id)}
  });
  document.getElementById('imChart').addEventListener('click',e=>{
    if(e.target.closest('.im-item'))return;
    popPinned=null;
    if(popHover)showImTip(popHover);else hideImTip();
  });
  document.getElementById('imScroll').addEventListener('scroll',()=>{
    if(!popPinned&&!popHover)return;
    if(popPinned)showImTip(popPinned);
    else{popHover=null;hideImTip()}
  },{passive:true});
  addEventListener('resize',()=>{
    if(document.getElementById('itemsModal').hidden)return;
    clearTimeout(popResizeT);
    popResizeT=setTimeout(()=>{
      syncImMode();
      if(document.getElementById('itemsModal').hidden||!popLayout)return;
      popPinned=null;popHover=null;hideImTip();
      const rows=imRows();if(rows.length)drawPopChart(rows);
    },140);
  });
  // список билдов
  document.getElementById('bpickBtn').onclick=e=>{
    e.stopPropagation();
    const pk=document.getElementById('bpicker'),pb=document.getElementById('bpickBtn');
    const open=pk.hidden;
    pk.hidden=!open;pb.setAttribute('aria-expanded',open?'true':'false');
  };
  document.addEventListener('click',e=>{
    const pk=document.getElementById('bpicker');
    if(pk&&!pk.hidden&&!e.target.closest('#bpicker')&&!e.target.closest('#bpickBtn'))closeBpicker();
    if(typeof imHeroMenuOpen==='function'&&imHeroMenuOpen()&&!e.target.closest('#imHeroPick'))closeImHeroMenu();
    const ri=document.getElementById('rankInfo');
    if(ri&&ri.open&&!e.target.closest('#rankInfo'))ri.open=false;
  });
  // нижняя панель на мобильных: те же действия, что и кнопки в билде
  document.getElementById('mbarItems').onclick=()=>{const b=document.getElementById('copyBtn');if(b)b.click()};
  document.getElementById('mbarId').onclick=()=>{const b=document.getElementById('copyIdBtn');if(b)b.click()};
  // плавное появление блоков при прокрутке (FAQ и футер)
  if(!REDUCED_MOTION&&'IntersectionObserver' in window){
    const els=[...document.querySelectorAll('#faq .sec-title, #faq details, footer > div')];
    els.forEach((el,i)=>{el.classList.add('io-reveal');el.style.setProperty('--io-i',i%4)});
    const io=new IntersectionObserver(es=>{
      es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('io-in');io.unobserve(e.target)}});
    },{threshold:.08,rootMargin:'0px 0px -5% 0px'});
    els.forEach(el=>io.observe(el));
  }
}

/* ошибка загрузки */
function showFatal(msg){
  const el=document.getElementById('listLoading');
  el.innerHTML='<span class="err">'+escapeHtml(msg)+'</span><br><button class="cta ghost retry-btn" style="margin-top:12px" onclick="location.reload()">Обновить страницу</button>';
  el.style.display='block';
}
init().catch(e=>showFatal('Не удалось загрузить данные: '+e.message));

/* ---------- мини-шапка при скролле ---------- */
(function(){
  const mh=document.getElementById('miniHead');
  const card=document.getElementById('heroCard');
  const obs=new IntersectionObserver(es=>{
    es.forEach(x=>{
      const show=!x.isIntersecting&&x.boundingClientRect.top<0;
      const was=mh.classList.contains('show');
      mh.classList.toggle('show',show);
      // после появления мини-шапки сразу подсветить текущий раздел
      if(show&&!was)setTimeout(()=>window.dispatchEvent(new Event('scroll')),370);
    });
  },{threshold:0});
  obs.observe(card);
  document.getElementById('toTop').onclick=()=>window.scrollTo({top:0,behavior:REDUCED_MOTION?'auto':'smooth'});
})();
