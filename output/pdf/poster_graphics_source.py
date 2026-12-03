from pathlib import Path
exec((Path('/Users/aranjothi/Downloads/startup4501/output/pdf/poster_source.py')).read_text().split('# Warm paper')[0])

def circle(x,y,r,fill,stroke=None,lw=3):
    c.setFillColor(HexColor(fill));c.setStrokeColor(HexColor(stroke or fill));c.setLineWidth(lw)
    c.circle(x,H-y,r,fill=1,stroke=bool(stroke))
def check(x,y,size=22,color=BLUE):
    line(x-size*.5,y,x-size*.12,y+size*.4,color,5)
    line(x-size*.12,y+size*.4,x+size*.6,y-size*.45,color,5)
def mic(x,y):
    rect(x-48,y-95,96,158,WHITE,48,NAVY,5)
    c.setStrokeColor(HexColor(NAVY));c.setLineWidth(6)
    p=c.beginPath();p.moveTo(x-76,H-y-8);p.curveTo(x-76,H-y-112,x+76,H-y-112,x+76,H-y-8);c.drawPath(p)
    line(x,y+90,x,y+130,NAVY,6);line(x-45,y+132,x+45,y+132,NAVY,6)
    for dy in [-48,-21,6]:line(x-22,y+dy,x+22,y+dy,BLUE,5)
def person(x,y):
    circle(x,y-60,56,WHITE,NAVY,4)
    p=c.beginPath();p.moveTo(x-112,H-y-118);p.curveTo(x-110,H-y+10,x+110,H-y+10,x+112,H-y-118)
    c.setFillColor(HexColor(WHITE));c.setStrokeColor(HexColor(NAVY));c.setLineWidth(4);c.drawPath(p,stroke=1,fill=1)
    for sx,sy,dx,dy in [(-153,-144,1,1),(153,-144,-1,1),(-153,151,1,-1),(153,151,-1,-1)]:
        line(x+sx,y+sy,x+sx+dx*37,y+sy,BLUE,6);line(x+sx,y+sy,x+sx,y+sy+dy*37,BLUE,6)
    circle(x+128,y+121,35,BLUE);check(x+128,y+121,25,WHITE)
def feedback(x,y):
    rect(x-151,y-124,302,175,WHITE,35,NAVY,4)
    p=c.beginPath();p.moveTo(x-75,H-y-48);p.lineTo(x-103,H-y-91);p.lineTo(x-25,H-y-48);p.close();c.setFillColor(HexColor(WHITE));c.drawPath(p,fill=1,stroke=0)
    for dy,w in [(-82,166),(-45,125),(-8,187)]:rect(x-98,y+dy,w,13,BLUE,6)
    star(x+125,y+100,61,'#F5B936');star(x-140,y+89,26,BLUE)
def pill(t,x,y,w,fill=WHITE,size=22):
    rect(x,y,w,44,fill,22,NAVY,1.6);text(t,x+w/2,y+12,size,'Bold',NAVY,'center')

rect(0,0,W,H,CREAM,0)
for x,y,r,col in [(0,40,160,PINK),(2520,440,130,MINT),(0,1110,90,YELLOW),(2590,1700,160,SKY)]:circle(x,y,r,col)
text('YipYip',72,54,174,'Round')
pill('YOUR PRACTICE PAL',830,83,340,YELLOW,24)
text('Practice what to say.',78,265,55,'Round')
text('And how you say it.',78,331,55,'Round',BLUE)
pill('FOR STUDENTS',1370,84,270,MINT,24)
rect(1370,171,460,124,WHITE,38,NAVY,3)
text('Big conversation?',1600,192,32,'Round',NAVY,'center')
text('Start small.',1600,239,37,'Round',BLUE,'center')
image(ROOT/'yipyip-ce/src/assets/pet/joyous.png',1940,44,355,342)
star(1874,99,31,YELLOW);star(2388,224,42,PINK);star(2323,73,22,BLUE)

text('One reply at a time.',72,430,42,'Round')
xs=[72,696,1320,1944]
cols=[SKY,MINT,PINK,YELLOW]
titles=['Say it','Frame it','Try one tip','Grow together']
sub=['Pick a lesson. Type or speak.','Camera on? Head + shoulders in.','Open View feedback. Try again.','Finish. Earn. Feed your pal.']
for i,x in enumerate(xs):
    card(x,510,560,490,cols[i])
    circle(x+51,561,27,NAVY);text(str(i+1),x+51,543,34,'Round',WHITE,'center')
    text(titles[i],x+280,856,44,'Round',NAVY,'center')
    text(sub[i],x+280,929,25,'Body',NAVY,'center')
    if i<3:arrow(x+577,749,x+607,749,BLUE)
mic(352,699)
person(976,692)
feedback(1600,704)
image(ROOT/'yipyip-ce/src/assets/pet/happy.png',2078,565,292,270)
pill('+ XP',2363,565,112,WHITE,24)
text('Practice + feedback [1]',352,1020,20,'Body',INK,'center')
text('Camera frames stay local',976,1020,20,'Body',INK,'center')
text('Actionable next steps [2]',1600,1020,20,'Body',INK,'center')
text('Playful progress [3]',2224,1020,20,'Body',INK,'center')

# A compact icon comparison replaces explanatory prose.
text('Our built-in loop',72,1112,36,'Round')
cx=72;cy=1180
text('Workflow',cx,cy,22,'Bold')
for xx,title in [(520,'YipYip'),(670,'ChatGPT'),(820,'Quippy')]:text(title,xx,cy,23,'Bold',BLUE if title=='YipYip' else NAVY,'center')
rows=[('Scenario practice',[1,2,1]),('Framing + movement notes',[1,0,0]),('Pet rewards: practice + focus',[1,0,0])]
for i,(label,vals) in enumerate(rows):
    yy=1236+i*58
    text(label,cx,yy-11,24,'Body')
    for xx,val in zip([520,670,820],vals):
        if val==1:circle(xx,yy,19,MINT);check(xx,yy,17)
        elif val==2:text('P',xx,yy-14,27,'Bold',INK,'center')
        else:text('?',xx,yy-15,27,'Bold',INK,'center')
wrap('Check = built in   P = prompt-led   ? = not verified*',72,1414,820,18,leading=23)

# Small but visual architecture; no long technical paragraph.
text('How it works',1005,1112,36,'Round')
rect(1105,1180,400,52,SKY,20);text('React + Vite',1305,1194,27,'Bold',NAVY,'center')
arrow(1200,1232,1140,1261);arrow(1415,1232,1475,1261)
rect(955,1271,300,56,MINT,20);text('Local vision',1105,1287,26,'Bold',NAVY,'center')
rect(1355,1271,300,56,PINK,20);text('Node.js > OpenAI',1505,1287,24,'Bold',NAVY,'center')
text('MediaPipe + local history',1105,1347,20,'Body',INK,'center')
text('Generate > validate > review',1505,1347,20,'Body',INK,'center')
pill('355 tests pass',955,1400,315,MINT,25)
pill('95.42% lines',1315,1400,340,SKY,25)

# Moat: a clear visual roadmap, not an established-data claim.
text('Moat roadmap',1815,1112,36,'Round')
my=1251
for xx,col in [(1875,SKY),(2155,PINK),(2435,MINT)]:
    circle(xx,my,50,col,NAVY,2.5)
rect(1853,my-28,44,58,WHITE,8,NAVY,2);check(1875,my+2,20)
arrow(2126,my-18,2180,my-18);arrow(2180,my+18,2126,my+18)
for xx,dy,rr in [(2413,-12,9),(2457,-12,9),(2435,-24,11)]:
    circle(xx,my+dy,rr,WHITE,NAVY,2)
    line(xx-12,my+dy+21,xx+12,my+dy+21,NAVY,3)
arrow(1943,my,2086,my);arrow(2223,my,2366,my)
for xx,word in [(1875,'Expert rubrics'),(2155,'Consented retries'),(2435,'Campus partners')]:
    text(word,xx,1333,23,'Bold',NAVY,'center')
text('Better evidence. Better practice.',2155,1410,26,'Round',BLUE,'center')

# Small footer carries accountability without competing with the story.
line(72,1492,2520,1492,NAVY,2)
team=[('Triet Truong','Product Manager'),('Aran Jothi','Software Developer'),('Kwanwoo Lee','Software Developer')]
for i,(name,role) in enumerate(team):
    xx=72+i*320;text(name,xx,1521,27,'Round');text(role,xx,1559,22,'Body',INK)
text('github.com/aranjothi/startup4501',72,1622,25,'Bold')
c.linkURL('https://github.com/aranjothi/startup4501',(72,H-1655,900,H-1610),relative=0,thickness=0)
refs=[('[1] Hoque et al. (2013): interview-practice trial, n=90.','https://doi.org/10.1145/2493432.2493502'),('[2] Hattie & Timperley (2007): goals, progress, next steps.','https://doi.org/10.3102/003465430298487'),('[3] Sailer & Homner (2020): gamification meta-analysis.','https://doi.org/10.1007/s10648-019-09498-w')]
for i,(label,url) in enumerate(refs):
    yy=1518+i*26;text(label,1100,yy,18,'Body',INK);c.linkURL(url,(1100,H-yy-23,2085,H-yy),relative=0,thickness=0)
wrap('*Public docs: quippyapp.com; OpenAI ChatGPT Voice, Dec 3, 2026.\n? means unverified, not absent. Outcome benchmark: not yet run.\nResearch supports design; YipYip outcomes remain untested.',1100,1604,1000,16,leading=21)
qr=qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M,box_size=10,border=4)
qr.add_data('https://github.com/aranjothi/startup4501');qr.make(fit=True)
qr.make_image(fill_color=NAVY,back_color='white').convert('RGB').save(TMP/'repo-qr.png')
image(TMP/'repo-qr.png',2255,1510,183,183)
text('REPO QR',2347,1688,17,'Bold',NAVY,'center')
text('AI-assisted build + tests. Unit / UI / integration. Human review share unquantified; legacy / entry points excluded. AI defaults: gpt-4.1-mini + gpt-6-luna; gpt-transcribe.',72,1691,14,'Body',INK)
c.showPage();c.save()
doc=fitz.open(pdf)
doc[0].get_pixmap(matrix=fitz.Matrix(.7,.7),alpha=False).save(OUT/'yipyip-poster-preview.png')
doc[0].get_pixmap(matrix=fitz.Matrix(300/72,300/72),alpha=False).save(TMP/'yipyip-poster-300dpi.png')
flat=canvas.Canvas(str(TMP/'YipYip Visual Poster 36x24.pdf'),pagesize=(W,H))
flat.drawImage(str(TMP/'yipyip-poster-300dpi.png'),0,0,W,H);flat.showPage();flat.save()
print('Revised poster:',pdf)
