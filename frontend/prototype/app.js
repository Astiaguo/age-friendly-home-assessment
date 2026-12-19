const paths=[
'M3 10L12 3L21 10V21H15V14H9V21H3Z',
'M12 3a9 9 0 1 0 .01 0M8 12l3 3 5-6',
'M14 3a2 2 0 1 0 .01 0M9 21l3-8 4 3 2 5M4 13l3-4 5-1 4 4h4M12 8v5',
'M9 3a2 2 0 1 0 .01 0M9 9l2 5h6l3 6h2M10 10h6M6 11a6 6 0 1 0 9 7',
'M2 12Q12-2 22 12Q12 26 2 12ZM12 9a3 3 0 1 0 .01 0',
'M12 3L2 20H22ZM12 9v5M12 17v.2',
'M21 15A9 9 0 0 1 9 3A9 9 0 1 0 21 15Z']
const icon=i=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[i]+'"/></svg>'
const labels=['行动自如','使用拐杖','使用轮椅','视力下降','曾经跌倒','夜间经常起床']
let selected=new Set([4]),step=0,budget=300
const main=document.querySelector('main'),bar=document.querySelector('footer div')
const has=i=>selected.has(i)
function choose(i){
 if(has(i))selected.delete(i)
 else{
 if(i<3) [0,1,2].forEach(j=>selected.delete(j))
 selected.add(i)
 }
 refresh()
}
function refresh(){
 main.querySelectorAll('.option').forEach((el,i)=>{
 el.classList.toggle('chosen',has(i));el.setAttribute('aria-pressed',has(i))
 })
 bar.firstElementChild.disabled=!selected.size
}
function findings(){
 const support=has(1)||has(2)||has(4),night=has(3)||has(5)
 return [
 ['淋浴区缺少防滑垫',2,'防滑垫',40,'示例中未确认地砖是否防滑。先核实地面材质，再考虑固定牢靠的防滑垫。'],
 ['浴室入口有门槛',2,'门槛斜坡板',120,'示例中入口有高差。先测量并请专业人员确认是否适合使用斜坡板。'],
 ['淋浴区没有扶手',support?2:1,'淋浴扶手',160,support?'考虑到行动需要或跌倒经历，示例将淋浴支撑列为优先项。安装前需确认墙体承重。':'淋浴区缺少支撑点。可请专业人员评估扶手安装位置。'],
 ['马桶旁没有扶手',support?2:1,'马桶扶手',180,support?'起身或转移时可能需要额外支撑，因此优先评估马桶旁扶手。':'请结合起坐习惯，确认是否需要安装抓杆。'],
 ['夜间照明不足',night?2:1,'感应夜灯',35,night?'考虑到视力或起夜频率，示例提高了照明优先级。':'示例中起夜路线没有照明，可考虑加装感应夜灯。'],
 ['通道堆放杂物',support?1:0,'清理通道',0,'示例中地面有收纳筐。移开杂物即可腾出通行空间。']
 ].sort((a,b)=>b[1]-a[1]||a[3]-b[3])
}
const badge=n=>'<em class="'+['low','medium','high'][n]+'">'+['低','中','高'][n]+'风险</em>'
function plan(){
 let left=budget,yes=[],no=[]
 for(const item of findings()){
 if(item[3]<=left){yes.push(item);left-=item[3]}else no.push(item)
 }
 return {yes,no,left}
}
function update(v){
 budget=+v
 const {yes,no,left}=plan()
 document.querySelector('input').value=budget
 document.querySelector('output').textContent='¥'+budget
 document.querySelectorAll('.preset button').forEach(b=>b.classList.toggle('active',+b.value===budget))
 function group(name,items){
 return items.length?'<h2>'+name+' · '+items.length+'</h2><div class="panel">'+items.map(([title,n,label,cost])=>'<div class="row">'+badge(n)+'<span>'+label+'</span><b>¥'+cost+'</b></div>').join('')+'</div>':''
 }
 document.querySelector('#result').innerHTML='<div class="between"><b>预计花费 ¥'+(budget-left)+'</b><span>剩余 ¥'+left+'</span></div><p class="blue">覆盖 '+yes.filter(x=>x[1]===2).length+' 项高风险，共 '+yes.length+' 项</p>'
 document.querySelector('#lists').innerHTML=group('预算内可做',yes)+group('暂未纳入',no)+'<p class="note">按高、中、低风险依次安排，同级先选低价项。金额为演示参考价，施工前需另行询价。</p>'
}
function show(n){
 step=n
 const items=findings(),count=k=>items.filter(x=>x[1]===k).length
 const profile=[...selected].map(i=>labels[i]).join('、')
 main.innerHTML='<nav>'+(n?'<button onclick="show(step-1)">上一步</button>':'<div class="brand">'+icon(0)+'长者友好家</div>')+'<small>模拟体验 · '+(n+1)+' / 3</small></nav><div class="track">'+[0,1,2].map(i=>'<i class="'+(i<=n?'on':'')+'"></i>').join('')+'</div><section><header><div><small>'+['居家安全评估','示例浴室 · 共 6 项隐患','示例浴室 · 改造方案'][n]+'</small><h1>'+['长者的日常情况','浴室评估报告','调整改造预算'][n]+'</h1><small>'+['选择符合的情况，可多选','点击隐患查看原因和建议','拖动滑块，清单实时更新'][n]+'</small></div><img src="home.svg" alt=""></header><div id="content"></div></section>'
 const content=document.querySelector('#content')
 bar.innerHTML='<button class="primary" onclick="show((step+1)%3)">'+['查看评估报告','规划改造预算','重新选择长者情况'][n]+'</button>'
 if(!n){
 content.innerHTML='<div class="panel">'+labels.map((l,i)=>'<button class="row option" onclick="choose('+i+')">'+icon(i+1)+'<span>'+l+'</span><i class="check" aria-hidden="true">✓</i></button>').join('')+'</div><p class="note">前三项单选，其余可多选。至少选择一项。体验使用模拟浴室数据，无需拍照。</p>'
 refresh()
 }else if(n===1){
 content.innerHTML='<div class="panel pad"><small>'+profile+'</small><div class="between" style="margin-top:12px">'+[2,1,0].map(k=>'<div>'+badge(k)+' <b>'+count(k)+' 项</b></div>').join('')+'</div></div><h2>需要留意的地方</h2><div class="panel">'+items.map(([t,k,,,why])=>'<details><summary>'+badge(k)+t+'</summary><p>'+why+'</p></details>').join('')+'</div><p class="note">分级仅用于演示，实际改造请结合现场评估。</p>'
 }else{
 content.innerHTML='<div class="panel pad"><output class="big"></output><input type="range" aria-label="预算（元）" min="0" max="1000" step="5" oninput="update(this.value)"><div class="between preset">'+[100,300,400,600].map(v=>'<button value="'+v+'" onclick="update(this.value)">¥'+v+'</button>').join('')+'</div><div id="result" aria-live="polite" style="margin-top:20px"></div></div><div id="lists"></div>'
 update(budget)
 }
 window.scrollTo(0,0)
}
show(0)
