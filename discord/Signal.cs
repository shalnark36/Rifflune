using System;
using System.IO;
using System.Text;
using System.Threading;

// One named kernel object per logon. Windows closes the last handle if a browser exits.
class YouTubeSignal {
    const string Name=@"Local\VKPulse.YouTubePlaying.v1";
    static bool Active(){
        EventWaitHandle h;
        if(!EventWaitHandle.TryOpenExisting(Name,out h))return false;
        h.Dispose();
        return true;
    }
    static void Main(string[] args){
        try {
            var input=new BinaryReader(Console.OpenStandardInput());
            int size=input.ReadInt32();
            if(size<1||size>100)return;
            var msg=Encoding.UTF8.GetString(input.ReadBytes(size)).Replace(" ","");
            bool chromium=args.Length>0 && args[0]=="chrome-extension://djgbifoohicenekhdbmepfignemmeokd/";
            // Firefox passes the native manifest path first and the add-on ID second.
            bool firefox=args.Length>=2 && args[1]=="youtube@vk-pulse.local";
            if(chromium || firefox){
                if(msg!="{\"playing\":true}")return;
                using(var signal=new EventWaitHandle(true,EventResetMode.ManualReset,Name))input.ReadByte();
                return;
            }
            if(msg!="{\"listen\":true}")return;
            var output=new BinaryWriter(Console.OpenStandardOutput());
            var done=new ManualResetEvent(false);
            new Thread(()=>{try{input.ReadByte();}catch{}finally{done.Set();}}){IsBackground=true}.Start();
            bool? last=null;
            do {
                bool active=Active();
                if(last!=active){
                    byte[] data=Encoding.UTF8.GetBytes(active?"{\"playing\":true}":"{\"playing\":false}");
                    output.Write(data.Length);output.Write(data);output.Flush();last=active;
                }
            }while(!done.WaitOne(300));
        }catch(IOException){}catch(UnauthorizedAccessException){}
    }
}
