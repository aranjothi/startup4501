from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor, Color
from reportlab.lib.utils import ImageReader
from PIL import Image
import qrcode
import fitz
import math

ROOT = Path('/Users/aranjothi/Downloads/startup4501')
OUT = ROOT/'output/pdf'
TMP = ROOT/'tmp/pdfs'
W,H = 2592,1728
for name,file in [('Round','Arial Rounded Bold.ttf'),('Body','Arial.ttf'),('Bold','Arial Bold.ttf')]:
    pdfmetrics.registerFont(TTFont(name,'/System/Library/Fonts/Supplemental/'+file))
NAVY='#243453'; BLUE='#426CE8'; MINT='#C8F2DF'; PINK='#FFD4E1'; YELLOW='#FFE59B'; SKY='#DCEBFF'; INK='#48566F'; WHITE='#FFFFFF'; CREAM='#FFFCF3'
pdf=OUT/'yipyip-presentation-poster-36x24.pdf'
c=canvas.Canvas(str(pdf),pagesize=(W,H),pageCompression=1)
c.setTitle('YipYip | Practice. Notice. Try again. | 36 x 24 in')
c.setAuthor('Triet Truong, Aran Jothi, Kwanwoo Lee')

def rect(x,y,w,h,fill,r=26,stroke=None,lw=2):
    c.setFillColor(HexColor(fill)); c.setStrokeColor(HexColor(stroke or fill)); c.setLineWidth(lw)
    c.roundRect(x,H-y-h,w,h,r,fill=1,stroke=bool(stroke))
def text(t,x,y,size=26,font='Body',color=NAVY,align='left'):
    c.setFillColor(HexColor(color)); c.setFont(font,size)
    {'left':c.drawString,'center':c.drawCentredString,'right':c.drawRightString}[align](x,H-y-size*.82,t)
def wrap(t,x,y,width,size=25,font='Body',color=INK,leading=None):
    leading=leading or size*1.27
    lines=[]
    for para in t.split('\n'):
        line=''
        for word in para.split():
            test=(line+' '+word).strip()
            if pdfmetrics.stringWidth(test,font,size)>width and line:
                lines.append(line); line=word
            else: line=test
        lines.append(line)
    for i,line in enumerate(lines):text(line,x,y+i*leading,size,font,color)
    return y+len(lines)*leading
def line(x1,y1,x2,y2,color=NAVY,lw=3):
    c.setStrokeColor(HexColor(color));c.setLineWidth(lw); c.line(x1,H-y1,x2,H-y2)
def arrow(x1,y1,x2,y2,color=BLUE):
    line(x1,y1,x2,y2,color,3)
    a=math.atan2(y2-y1,x2-x1)
    for d in [-.55,.55]:line(x2,y2,x2-12*math.cos(a+d),y2-12*math.sin(a+d),color,3)
def star(x,y,r,color):
    p=c.beginPath()
    for i in range(8):
        a=i*math.pi/4;rad=r if i%2==0 else r*.32
        xx=x+math.cos(a)*rad; yy=H-y+math.sin(a)*rad
        if i==0:p.moveTo(xx,yy)
        else:p.lineTo(xx,yy)
    p.close();c.setFillColor(HexColor(color));c.drawPath(p,fill=1,stroke=0)
def card(x,y,w,h,fill=WHITE):
    rect(x+7,y+9,w,h,'#D8DFEC',30)
    rect(x,y,w,h,fill,30,NAVY,2.4)
def heading(n,title,x,y):
    rect(x,y,52,46,NAVY,16);text(n,x+26,y+9,25,'Round',WHITE,'center')
    text(title,x+68,y+6,35,'Round')
def image(path,x,y,w,h):
    im=Image.open(path); iw,ih=im.size;s=min(w/iw,h/ih);ww=iw*s;hh=ih*s
    c.drawImage(ImageReader(im),x+(w-ww)/2,H-y-h+(h-hh)/2,ww,hh,mask='auto')

# Warm paper, bold stickers, generous safe margins.
rect(0,0,W,H,CREAM,0)
for x,y,r,col in [(55,110,70,PINK),(2525,380,90,MINT),(33,1030,45,YELLOW),(2530,1580,75,SKY)]:
    c.setFillColor(HexColor(col));c.circle(x,H-y,r,fill=1,stroke=0)
star(1392,94,25,YELLOW);star(2075,280,29,PINK);star(1748,63,18,BLUE)
text('YipYip',64,53,145,'Round')
rect(636,72,330,56,YELLOW,28,NAVY,2)
text('YOUR PRACTICE PAL',801,89,23,'Round',NAVY,'center')
text('Practice what to say.',70,221,52,'Round')
text('And how you say it.',70,283,52,'Round',BLUE)
wrap('For students who want a little practice before the real conversation.',1010,224,650,30,'Body',NAVY,39)
rect(1010,321,216,42,MINT,21);text('SHORT LESSONS',1118,333,19,'Bold',NAVY,'center')
rect(1239,321,217,42,PINK,21);text('CLEAR NEXT STEPS',1347,333,18,'Bold',NAVY,'center')
image(ROOT/'yipyip-ce/src/assets/pet/joyous.png',1735,38,300,318)
rect(1975,57,174,62,WHITE,24,NAVY,2)
text('Let\'s try it!',2062,77,24,'Round',NAVY,'center')

# Provisional QR points to the actual repository, not a fake live app.
qr=qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M,box_size=10,border=4)
qr.add_data('https://github.com/aranjothi/startup4501');qr.make(fit=True)
qrimg=qr.make_image(fill_color=NAVY,back_color='white').convert('RGB');qrimg.save(TMP/'repo-qr.png')
card(2205,48,323,300,SKY)
image(TMP/'repo-qr.png',2275,64,183,183)
text('Explore the repo',2366,257,27,'Round',NAVY,'center')
text('Temporary QR destination',2366,296,18,'Body',INK,'center')

# First row: demo, fair comparison, evidence.
X=[64,896,1728]; Y=402; CW=800; CH=594
for x,col in zip(X,[WHITE,WHITE,WHITE]):card(x,Y,CW,CH,col)
heading('01','Try it in 3 minutes',96,429)
steps=[('Pick a conversation','Home > recommended lesson. Type or speak a reply.',SKY),('See how you come across','Turn on Visual feedback. Fit your head and shoulders.',MINT),('Find one thing to try','Open View feedback for words + delivery. Try again.',PINK),('Grow your practice pal','Finish a lesson for rewards. Try a focus session, too.',YELLOW)]
for i,(title,body,col) in enumerate(steps):
    yy=505+i*110
    rect(96,yy,60,60,col,20,NAVY,1.5);text(str(i+1),126,yy+14,32,'Round',NAVY,'center')
    text(title,176,yy+1,29,'Round');wrap(body,176,yy+41,640,24,leading=29)
text('Your next small win starts with one reply.',96,960,25,'Round',BLUE)

heading('02','Where we stand',928,429)
text('Specific workflows, compared fairly',928,493,24,'Body',INK)
tx=928;ty=540; widths=[340,128,128,140]
for i,(label,col) in enumerate(zip(['Workflow','YipYip','ChatGPT','Quippy'],[SKY,MINT,SKY,SKY])):
    xx=tx+sum(widths[:i]);rect(xx,ty,widths[i]-3,48,col,12)
    text(label,xx+12,ty+14,21,'Bold')
rows=[('Guided conversation\npractice','Built in','Prompt-led','Built in'),('Camera framing +\nper-reply movement notes','Built in','Unverified*','Unverified*'),('Second-model review\nof AI feedback','Built in','Unverified*','Unverified*'),('Pet rewards across\npractice + focus sessions','Built in','Unverified*','Unverified*')]
for i,row in enumerate(rows):
    yy=598+i*65
    if i%2==0:rect(tx,yy-3,736,61,'#F3F6FC',10)
    for j,label in enumerate(row):
        xx=tx+sum(widths[:j]);wrap(label,xx+10,yy+6,widths[j]-13,20 if j==0 else 18,'Bold' if j==1 else 'Body',NAVY if j<2 else INK,24)
wrap('*Specific workflow not verified in public sources; not a claim of absence. ChatGPT supports voice and eligible mobile video. Sources: [4,5], reviewed Dec 3, 2026.',928,874,731,18,leading=23)
rect(928,950,736,30,MINT,12)
text('Our focus: words + delivery + a reason to return.',1296,957,20,'Round',NAVY,'center')

heading('03','Research behind the idea',1760,429)
research=[('Practice before the real moment','Simulated interviews with feedback improved interview ratings in a student trial.','Hoque et al. (2013) [1]  |  n = 90; MACH, not YipYip',SKY),('Make the next step clear','Effective feedback connects goals, progress, and what to do next.','Hattie & Timperley (2007) [2]',PINK),('Make coming back feel rewarding','Gamification can support motivation in learning; results vary by design and setting.','Sailer & Homner (2020) [3]',MINT)]
for i,(title,body,ref,col) in enumerate(research):
    yy=509+i*145
    rect(1760,yy,736,131,col,22)
    text(title,1780,yy+17,27,'Round')
    wrap(body,1780,yy+55,694,24,leading=29)
    text(ref,1780,yy+111,17,'Body')
wrap('Research informs the design. YipYip learning outcomes have not yet been evaluated.',1760,956,736,18,leading=22)

# Second row: architecture, measured engineering evidence, and honest moat.
BY=1028;BH=445
for x in X:card(x,BY,CW,BH,WHITE)
text('Under the hood',96,1057,35,'Round')
text('Local signals. Reviewed AI. One experience.',96,1104,23,'Body',INK)
rect(207,1152,520,55,SKY,18,NAVY,1.5)
text('React + Vite  |  Chrome / web preview',467,1169,23,'Bold',NAVY,'center')
arrow(335,1207,275,1240);arrow(600,1207,660,1240)
rect(96,1247,345,64,MINT,18,NAVY,1.5)
text('MediaPipe: face / hands / pose',268,1268,20,'Bold',NAVY,'center')
rect(470,1247,362,64,PINK,18,NAVY,1.5)
text('Node.js  |  HTTP + WebSocket',651,1268,21,'Bold',NAVY,'center')
arrow(268,1311,268,1335);arrow(651,1311,651,1335)
rect(96,1342,345,53,MINT,17);text('Local history + progress',268,1358,22,'Bold',NAVY,'center')
rect(470,1342,362,53,PINK,17);text('OpenAI: generate > review',651,1358,22,'Bold',NAVY,'center')
wrap('Camera frames stay on-device. Text/audio use server services.\nCodex-assisted build. AI defaults: gpt-4.1-mini, gpt-6-luna,\ngpt-transcribe. History: IndexedDB + Chrome/local storage.',96,1401,736,17,leading=20)

text('Built, tested, still learning',928,1057,35,'Round')
text('355 / 355',928,1111,61,'Round',BLUE)
text('automated tests passing',928,1180,24,'Bold')
text('Line coverage',1350,1115,22,'Bold');text('95.42%',1350,1144,48,'Round',BLUE)
rect(1350,1204,314,16,SKY,8);rect(1350,1204,314*.9542,16,BLUE,8)
wrap('Unit, component, HTTP/WebSocket integration and regression tests. Branch coverage: 87.77%.',928,1238,736,23,leading=29)
wrap('AI-assisted tests; automated run verified Dec 3, 2026. Human authorship/review share not quantified. Coverage excludes legacy code and entry points.',928,1312,736,18,leading=23)
wrap('Comparative benchmark not run yet. Planned: matched tasks vs. ChatGPT + Quippy; completion, first-reply time and feedback usefulness.',928,1383,736,18,'Bold',INK,22)

text('The moat we are building',1760,1057,35,'Round')
text('Defensibility grows from evidence + adoption.',1760,1104,23,'Body',INK)
moats=[('Expert-reviewed coaching','Build a distinctive rubric and a growing evaluation set.'),('Learning from retries','With consent, measure which advice helps on the next try.'),('A campus feedback loop','Partner with student groups and career teams to improve practice.')]
for i,(title,body) in enumerate(moats):
    yy=1150+i*82
    rect(1760,yy+2,12,55,[BLUE,'#F28AAA','#5FBF96'][i],6)
    text(title,1790,yy,26,'Round');wrap(body,1790,yy+35,700,21,leading=26)
rect(1760,1407,736,28,YELLOW,12);text('ROADMAP  |  No proprietary dataset or outcome moat claimed yet.',2128,1414,17,'Bold',NAVY,'center')

# Footer: names and legible, precise source trail.
line(64,1491,2528,1491,NAVY,2)
text('MEET THE TEAM',64,1512,20,'Bold',BLUE)
team=[('Triet Truong','Product Manager'),('Aran Jothi','Software Developer'),('Kwanwoo Lee','Software Developer')]
for i,(name,role) in enumerate(team):
    x=64+i*302;text(name,x,1551,27,'Round');text(role,x,1587,21,'Body',INK)
text('github.com/aranjothi/startup4501',64,1640,24,'Bold')
c.linkURL('https://github.com/aranjothi/startup4501',(64,H-1675,770,H-1635),relative=0,thickness=0)
text('SOURCES / READ MORE',1020,1512,20,'Bold',BLUE)
refs=[
('[1] Hoque et al. (2013). MACH: My Automated Conversation coacH. UbiComp.','https://doi.org/10.1145/2493432.2493502'),
('[2] Hattie & Timperley (2007). The Power of Feedback. Rev. Educ. Res.','https://doi.org/10.3102/003465430298487'),
('[3] Sailer & Homner (2020). The Gamification of Learning: A Meta-analysis.','https://doi.org/10.1007/s10648-019-09498-w'),
('[4] Quippy: quippyapp.com   [5] OpenAI Help: ChatGPT Voice (public product docs).','https://quippyapp.com/'),
]
for i,(label,url) in enumerate(refs):
    yy=1549+i*29;text(label,1020,yy,19,'Body',INK)
    c.linkURL(url,(1020,H-yy-24,2500,H-yy+2),relative=0,thickness=0)
c.linkURL('https://help.openai.com/en/articles/20001274-chatgpt-voice',(1650,H-1660,2500,H-1632),relative=0,thickness=0)
text('Prototype snapshot: December 3, 2026. Test coverage is not a measure of AI quality or learning outcomes.',1020,1679,18,'Body',INK)
c.showPage();c.save()

doc=fitz.open(pdf)
assert len(doc)==1
assert tuple(doc[0].rect)==(0,0,W,H)
doc[0].get_pixmap(matrix=fitz.Matrix(.7,.7),alpha=False).save(OUT/'yipyip-poster-preview.png')
print(pdf)
print('Page size:',doc[0].rect,'| Extracted characters:',len(doc[0].get_text()))
