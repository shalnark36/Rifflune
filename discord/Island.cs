using System;
using System.IO;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Wpf;
using Microsoft.Web.WebView2.Core;
using Msg=System.Collections.Generic.Dictionary<string,object>;

static class Island {
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h,int n);
    [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h,int n,int value);
    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr hwnd,int message,IntPtr wp,IntPtr lp);
    [StructLayout(LayoutKind.Sequential)] struct CursorPoint {public int x,y;}
    [DllImport("user32.dll")] static extern bool GetCursorPos(out CursorPoint p);
    static Action<object> send;
    static Player capsule,player;
    static List<Msg> photo=new List<Msg>();
    static JavaScriptSerializer json=new JavaScriptSerializer();
    static bool Flag(Msg m,string k){return m.ContainsKey(k)&&m[k] is bool&&(bool)m[k];}
    static double Num(Msg m,string k,double def){return m.ContainsKey(k)?Convert.ToDouble(m[k]):def;}
    static string Read(string name){
        using(var reader=new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream(name)))return reader.ReadToEnd();
    }
    static string Forest(){
        using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("forest.jpg"))
        using(var bytes=new MemoryStream()){
            stream.CopyTo(bytes);
            return Convert.ToBase64String(bytes.ToArray());
        }
    }
    static string Page(){
        string html=Read("popup.html");
        int a=html.IndexOf("<main id=\"controls\">"),b=html.IndexOf("</section>",a);
        string body=html.Substring(a,b-a).Replace("src=\"\"","");
        return "<!doctype html><html class=\"standalone\" lang=\"ru\"><meta charset=utf-8><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:\"><style>"+
            Read("popup.css")+Read("studio.css")+Read("player.css")+Read("desktop.css")+"</style><body>"+
            "<div id=\"glass\"><div id=\"scene\"><canvas id=\"light\" hidden></canvas></div><div class=\"pane\"></div><canvas id=\"flakes\" hidden></canvas>"+
            body+"<div id=\"meter\" class=\"frequency\" aria-hidden=\"true\"></div></section></main></div><script>"+
            Read("common.js")+"\nwindow.forestSource='data:image/jpeg;base64,"+Forest()+"';\n"+Read("glass.js")+"\n"+Read("effects.js")+"\n"+Read("lang.js")+"\n"+Read("motion.js")+"\n"+Read("inputs.js")+"\n"+Read("sound.js")+"\n"+Read("desktop.js")+"</script></body></html>";
    }
    static DoubleAnimation Tween(double a,double b,double ms){
        return new DoubleAnimation(a,b,TimeSpan.FromMilliseconds(ms)){EasingFunction=new CubicEase{EasingMode=EasingMode.EaseOut}};
    }
    class Player {
        readonly bool pin;
        readonly Window win;
        readonly WebView2CompositionControl view;
        readonly DispatcherTimer timer=new DispatcherTimer();
        readonly DispatcherTimer pointer=new DispatcherTimer{Interval=TimeSpan.FromMilliseconds(20)};
        int lastX=-1,lastY=-1;
        void ReflectPointer(){
            CursorPoint cursor;
            if(!visible||!ready||!GetCursorPos(out cursor))return;
            var point=view.PointFromScreen(new Point(cursor.x,cursor.y));
            if(pin){
                // WebView2 can miss MouseLeave when Windows takes the mouse during a drag.
                double w=win.ActualWidth,h=win.ActualHeight;
                double r=Math.Min(h/2,Num(state,"radius",30)*w/394);
                double ax=Math.Max(0,Math.Abs(point.X-w/2)-w/2+r);
                double ay=Math.Max(0,Math.Abs(point.Y-h/2)-h/2+r);
                if(ax*ax+ay*ay>r*r){
                    pointer.Stop();
                    Post(new {resetPointer=true});
                }
                return;
            }
            int x=(int)Math.Round(point.X*344/Math.Max(view.ActualWidth,1));
            int y=(int)Math.Round(point.Y*72/Math.Max(view.ActualHeight,1));
            double radius=Math.Min(36,Math.Max(16,Num(state,"radius",30)));
            double dx=Math.Max(0,Math.Abs(x-172)-(172-radius));
            double dy=Math.Max(0,Math.Abs(y-36)-(36-radius));
            if(dx*dx+dy*dy>radius*radius)x=y=-1000;
            if(lastX==x&&lastY==y)return;
            lastX=x;lastY=y;
            Post(new {reflection=true,x,y});
        }
        readonly ScaleTransform scale=new ScaleTransform();
        bool ready,visible,motion,entering;
        double speed;
        int sequence,drawer,foldSerial,heldFold;
        readonly DispatcherTimer foldTimeout=new DispatcherTimer{Interval=TimeSpan.FromSeconds(2)};
        void FinishFold(){
            foldTimeout.Stop();
            if(heldFold==0)return;
            heldFold=0;
            if(visible && state!=null)ResizePlayer(state);
        }
        Msg state,art;
        public Player(bool pinned){
            pin=pinned;
            foldTimeout.Tick+=delegate{FinishFold();};
            win=new Window{Title="Rifflune",Topmost=true,ShowInTaskbar=false,ShowActivated=false,Focusable=false,WindowStyle=WindowStyle.None,
                ResizeMode=ResizeMode.NoResize,AllowsTransparency=true,Background=Brushes.Transparent,Opacity=0,Width=394,Height=188};
            var area=SystemParameters.WorkArea;
            win.Top=area.Top+20;win.Left=area.Right-win.Width-24;
            win.SourceInitialized+=delegate{
                var h=new System.Windows.Interop.WindowInteropHelper(win).Handle;
                SetWindowLong(h,-20,GetWindowLong(h,-20)|0x08000000|0x80|(pin?0:0x20));
            };
            view=new WebView2CompositionControl{DefaultBackgroundColor=System.Drawing.Color.Transparent,
                RenderTransform=scale,RenderTransformOrigin=new Point(.5,.5),Focusable=false,AllowDrop=false};
            // Keep the WebView input surface within the visible window across drawer
            // transitions. Only the clipped, hit-testable window changes size.
            if(pin){
                var host=new System.Windows.Controls.Grid{ClipToBounds=true};
                view.VerticalAlignment=VerticalAlignment.Top;
                host.Children.Add(view);
                win.Content=host;
            }else win.Content=view;
            if(pin)view.MouseLeave+=delegate{Post(new {resetPointer=true});};
            timer.Tick+=delegate{Hide();};
            pointer.Tick+=delegate{ReflectPointer();};
            if(pin){
                pointer.Interval=TimeSpan.FromMilliseconds(50);
                view.PreviewMouseMove+=delegate{if(visible&&motion&&!pointer.IsEnabled)pointer.Start();};
            }
            win.Loaded+=async delegate{
                try{
                    var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"WebView2Data"));
                    await view.EnsureCoreWebView2Async(env);
                    var core=view.CoreWebView2;
                    core.Settings.AreDefaultContextMenusEnabled=false;
                    core.Settings.AreDevToolsEnabled=false;
                    core.Settings.IsZoomControlEnabled=false;
                    core.Settings.AreBrowserAcceleratorKeysEnabled=false;
                    core.Settings.IsStatusBarEnabled=false;
                    core.NewWindowRequested+=(o,e)=>e.Handled=true;
                    core.PermissionRequested+=(o,e)=>e.State=CoreWebView2PermissionState.Deny;
                    core.NavigationStarting+=(o,e)=>{if(e.Uri!="about:blank"&&!e.Uri.StartsWith("data:text/html"))e.Cancel=true;};
                    core.WebMessageReceived+=(o,e)=>Message(json.Deserialize<Msg>(e.WebMessageAsJson));
                    core.NavigateToString(Page());
                }catch(Exception error){send(new {status="render-error",reason=error.GetType().Name});}
            };
        }
        void Drag(){
            if((GetAsyncKeyState(1)&0x8000)==0)return;
            var hwnd=new System.Windows.Interop.WindowInteropHelper(win).Handle;
            System.Windows.Input.Mouse.Capture(null);
            ReleaseCapture();
            // SC_MOVE | HTCAPTION. Windows moves the HWND as one surface.
            PostMessage(hwnd,0x0112,new IntPtr(0xF012),IntPtr.Zero);
        }
        void Message(Msg m){
            string command=m["command"] as string;
            if(command=="ready"){
                ready=true;
                if(visible){Present();foreach(var part in photo)Post(part);}
                return;
            }
            if(command=="painted"){
                if(visible&&Num(m,"id",-1)==sequence)Reveal();
                return;
            }
            if(!pin)return;
            if(command=="numeric"){
                bool active=Flag(m,"active");
                var hwnd=new System.Windows.Interop.WindowInteropHelper(win).Handle;
                int style=GetWindowLong(hwnd,-20);
                SetWindowLong(hwnd,-20,active?style&~0x08000000:style|0x08000000);
                win.Focusable=view.Focusable=active;
                if(active){win.Activate();view.Focus();}
                return;
            }
            if(command=="drawer"){
                drawer=(int)Math.Min(360,Math.Max(0,Num(m,"height",0)));
                if(visible && state!=null)ResizePlayer(state);
                return;
            }
            if(command=="folded"){
                if(heldFold!=0 && Num(m,"ticket",-1)==heldFold)FinishFold();
                return;
            }
            if(command=="compact"){send(new {command="compact",active=Flag(m,"active")});return;}
            if(command=="drag"){Drag();return;}
            if(command=="close"){Hide();send(new {status="closed"});return;}
            if(command=="prev_track"||command=="next_track"||command=="play_pause"||command=="add_track"||command=="seek"||command=="volume"||command=="focus-toggle"||command=="eq-toggle"||command=="cutoff"||command=="eq-bands")send(m);
        }
        public void Post(object message){if(ready)view.CoreWebView2.PostWebMessageAsJson(json.Serialize(message));}
        public void Meter(Msg m){
            if(!visible||state==null||Flag(state,"preview"))return;
            state["paused"]=Flag(m,"paused");
            Post(m);
        }
        public void Art(Msg m){art=m;if(ready){Post(m);art=null;}}
        void ResizePlayer(Msg m){
                double z=Math.Max(.6,Math.Min(1,Num(m,"size",100)/100));
                if(Flag(m,"hideButtons") && heldFold==0)drawer=0;
                double width=Math.Round(394*z),height=Math.Round((Flag(m,"hideButtons")?140:188+drawer)*z);
                if(heldFold!=0)height=Math.Max(height,win.Height);
                double backing=height;
                if(view.Height!=backing)view.Height=backing;
                if(win.Width!=width||win.Height!=height){
                    var area=SystemParameters.WorkArea;
                    double right=win.Left+win.Width;
                    win.Width=width;win.Height=height;
                    win.Left=win.Left>=area.Left&&win.Left<area.Right?Math.Max(area.Left,right-width):right-width;
                    if(win.Top>=area.Top&&win.Top<area.Bottom&&win.Left>=area.Left&&win.Left<area.Right)
                        win.Top=Math.Min(win.Top,area.Bottom-height);
                }
        }
        public void Update(Msg m){
            // Do not collapse a visible capsule when only its radius or tint changes.
            entering=!visible||entering;
            // Keep the old surface until the WebView has drawn the last
            // collapsed frame. Track updates must not restart the transition.
            if(pin){
                if(!visible||!Flag(m,"hideButtons")||!Flag(m,"motion")){
                    heldFold=0;foldTimeout.Stop();
                }else if(ready&&state!=null&&!Flag(state,"hideButtons")){
                    heldFold=++foldSerial;
                    foldTimeout.Stop();foldTimeout.Start();
                }
                m["foldTicket"]=heldFold;
            }
            state=m;
            if(art!=null&&!Object.Equals(art["cover"],m["cover"]))art=null;
            motion=Flag(m,"motion");speed=Num(m,"speed",100)/100;
            if(pin){
                ResizePlayer(m);
            }else{
                var area=SystemParameters.WorkArea;
                double factor=Math.Max(.6,Math.Min(1.35,Num(m,"size",100)/100));
                win.Width=Math.Round(344*factor);win.Height=Math.Round(72*factor);
                win.Top=Flag(m,"bottom")?area.Bottom-win.Height-10:area.Top+9;
                win.Left=Math.Round(area.Left+(area.Width-win.Width)/2);
            }
            visible=true;
            if(!win.IsVisible)win.Show();
            if(ready)Present();
        }
        void Present(){
            sequence++;timer.Stop();
            state["presentId"]=sequence;
            Post(state);if(art!=null){Post(art);art=null;}
            if(win.Opacity<.01)win.Opacity=.01;
        }
        void Reveal(){
            bool enter=motion&&entering;
            entering=false;
            win.BeginAnimation(UIElement.OpacityProperty,null);
            scale.BeginAnimation(ScaleTransform.ScaleXProperty,null);scale.BeginAnimation(ScaleTransform.ScaleYProperty,null);
            win.Opacity=1;
            if(enter){
                var open=Tween(pin?.96:.75,1,385/speed);
                open.EasingFunction=new QuinticEase{EasingMode=EasingMode.EaseOut};
                scale.BeginAnimation(ScaleTransform.ScaleXProperty,open);
                scale.BeginAnimation(ScaleTransform.ScaleYProperty,open);
                win.BeginAnimation(UIElement.OpacityProperty,Tween(0,1,165/speed));
            }
            pointer.Stop();
            if(pin&&motion)pointer.Start();
            if(!pin&&motion&&Flag(state,"frame")){
                lastX=-2000;ReflectPointer();pointer.Start();
            }else if(!pin)Post(new {reflection=true,x=-1000,y=-1000});
            if(!pin){timer.Interval=TimeSpan.FromSeconds(Num(state,"seconds",3));timer.Start();}
            send(new {status="shown"});
        }
        public void Hide(){
            if(!visible)return;
            visible=false;pointer.Stop();timer.Stop();heldFold=0;foldTimeout.Stop();int version=++sequence;
            Action end=()=>{if(version==sequence){Post(new {sleep=true});win.Opacity=0;win.Hide();}};
            if(!motion||!ready){end();return;}
            double ms=(pin?195:320)/speed;
            var fade=Tween(win.Opacity,0,ms);
            fade.EasingFunction=new CubicEase{EasingMode=EasingMode.EaseIn};
            fade.Completed+=delegate{end();};
            var shrink=Tween(scale.ScaleX,pin?.92:.58,ms);
            shrink.EasingFunction=new CubicEase{EasingMode=EasingMode.EaseInOut};
            scale.BeginAnimation(ScaleTransform.ScaleXProperty,shrink);
            scale.BeginAnimation(ScaleTransform.ScaleYProperty,shrink);
            win.BeginAnimation(UIElement.OpacityProperty,fade);
        }
    }
    static void Handle(Msg m){
        if(Flag(m,"beat")){
            if(player!=null)player.Post(m);
            if(capsule!=null)capsule.Post(m);
            return;
        }
        if(Flag(m,"photo")){
            if(Flag(m,"reset"))photo.Clear();
            if(photo.Count<160)photo.Add(m);
            if(player!=null)player.Post(m);
            if(capsule!=null)capsule.Post(m);
            return;
        }
        if(Flag(m,"meterOnly")){if(capsule!=null)capsule.Meter(m);return;}
        if(Flag(m,"rate")){if(capsule!=null)capsule.Post(m);return;}
        if(Flag(m,"hideIsland")){if(capsule!=null)capsule.Hide();return;}
        if(Flag(m,"closeFloat")){if(player!=null)player.Hide();return;}
        bool pin=Flag(m,"pin");
        if(Flag(m,"art")){var target=pin?player:capsule;if(target!=null)target.Art(m);return;}
        if(pin){if(player==null)player=new Player(true);player.Update(m);}
        else{if(capsule==null)capsule=new Player(false);capsule.Update(m);}
    }
    public static void Show(Msg first,Func<Msg> next,Action<object> output){
        send=output;
        var app=new Application{ShutdownMode=ShutdownMode.OnExplicitShutdown};
        app.Startup+=delegate{
            Handle(first);
            new Thread(()=>{
                try{for(;;){var m=next();app.Dispatcher.Invoke(new Action(()=>Handle(m)));}}
                catch{app.Dispatcher.BeginInvoke(new Action(()=>app.Shutdown()));}
            }){IsBackground=true}.Start();
        };
        app.Run();
    }
}
