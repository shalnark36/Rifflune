using System;
using System.IO;
using System.IO.Pipes;
using System.Text;
using System.Diagnostics;
using System.Threading;
using System.Web.Script.Serialization;
using System.Collections.Generic;
using System.Text.RegularExpressions;

class DiscordBridge {
    static readonly Stream input=Console.OpenStandardInput(), output=Console.OpenStandardOutput();
    static NamedPipeClientStream pipe;
    static int channel;
    static volatile bool closing;
    sealed class Request {
        public readonly string Nonce=Guid.NewGuid().ToString();
        public readonly int Id;
        public readonly string Title;
        public readonly long Start,End;
        public Request(int id,Dictionary<string,object> activity) {
            Id=id; Title=(string)activity["details"];
            Start=Stamp(activity,"start");End=Stamp(activity,"end");
        }
    }
    static volatile Request pending;
    static readonly object gate=new object();
    static readonly ManualResetEvent ready=new ManualResetEvent(false);
    static byte[] Read(Stream stream,int count) {
        if(count<0 || count>1048576) throw new InvalidDataException();
        var data=new byte[count];
        for(int pos=0;pos<count;) {
            int n=stream.Read(data,pos,count-pos);
            if(n==0) throw new EndOfStreamException();
            pos+=n;
        }
        return data;
    }
    static int Number(Stream stream) { return BitConverter.ToInt32(Read(stream,4),0); }
    static Dictionary<string,object> Parse(byte[] data) {
        return new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(Encoding.UTF8.GetString(data));
    }
    static void Send(Stream stream,int op,object value) {
        byte[] bytes=value as byte[] ?? Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(value));
        lock(gate) {
            if(op>=0) stream.Write(BitConverter.GetBytes(op),0,4);
            stream.Write(BitConverter.GetBytes(bytes.Length),0,4);
            stream.Write(bytes,0,bytes.Length);
            stream.Flush();
        }
    }
    static void Status(string status) { Send(output,-1,new {status}); }
    static int ErrorCode(Dictionary<string,object> msg) {
        object value;
        return msg!=null && msg.TryGetValue("code",out value) && value is int ? (int)value : 0;
    }
    static long Stamp(Dictionary<string,object> activity,string field) {
        object stamp,value;
        if(activity==null || !activity.TryGetValue("timestamps",out stamp))return 0;
        var times=stamp as Dictionary<string,object>;
        if(times==null || !times.TryGetValue(field,out value))return 0;
        long n;
        return Int64.TryParse(Convert.ToString(value),out n)?n:0;
    }
    static void Receive() {
        bool connected=false;
        try {
            for(;;) {
                int op=Number(pipe);
                var body=Read(pipe,Number(pipe));
                if(op==3) { Send(pipe,4,body);continue; }
                if(op!=1 && op!=2)continue;
                var msg=Parse(body);
                object evt,cmd,nonce,data;
                msg.TryGetValue("nonce",out nonce);
                msg.TryGetValue("evt",out evt);
                msg.TryGetValue("cmd",out cmd);
                msg.TryGetValue("data",out data);
                var result=data as Dictionary<string,object>;
                object nested;
                if(result!=null && result.TryGetValue("activity",out nested) && nested is Dictionary<string,object>)
                    result=(Dictionary<string,object>)nested;
                var request=pending;
                var stage=connected?"SET_ACTIVITY":"handshake";
                if(op==2) {
                    Send(output,-1,new {status="offline",stage,code=ErrorCode(msg)});
                    break;
                }
                if(nonce!=null && (request==null || !Object.Equals(nonce,request.Nonce)))continue;
                if((string)evt=="READY") {
                    connected=true;ready.Set();continue;
                }
                if((string)evt=="ERROR") {
                    Send(output,-1,new {status="rejected",stage,code=ErrorCode(result)});
                    break;
                }
                if(!connected || request==null || nonce==null || evt!=null || (string)cmd!="SET_ACTIVITY")continue;
                // Discord clients may return a normalized activity or just an ACK.
                // Keep account and track information out of diagnostic messages.
                object value;
                bool matched=result!=null && result.TryGetValue("details",out value) &&
                    Object.Equals(request.Title,value);
                int? echoType=null;
                if(result!=null && result.TryGetValue("type",out value) && value is int)
                    echoType=(int)value;
                bool? art=null;
                if(matched && result.TryGetValue("assets",out value)) {
                    var assets=value as Dictionary<string,object>;
                    art=assets!=null && assets.TryGetValue("large_image",out value) && !String.IsNullOrEmpty(value as string);
                }
                string timer=null;
                if(request.Start>0 && request.End>request.Start && result!=null) {
                    long start=Stamp(result,"start"),end=Stamp(result,"end");
                    if(start>0 && end>start){
                        bool ms=request.Start>100000000000L;
                        long expected=request.Start*(ms?1:1000),finish=request.End*(ms?1:1000);
                        if(ms && start/1000==request.Start && end/1000==request.End)timer="scaled";
                        else if(!ms && start==request.Start && end==request.End)timer="short";
                        else if(Math.Abs(start-expected)<1000 && Math.Abs(end-finish)<1000)timer="ok";
                        else timer="mismatch";
                    }else if(matched)timer="missing";
                }
                Send(output,-1,new {status="live",request=request.Id,@checked=matched,channel,echoType,art,timer});
            }
        } catch {if(!closing)try{Status("offline");}catch{}}
        if(!closing)Environment.Exit(0);
    }
    [STAThread]
    static void Main() {
        try {
            var msg=Parse(Read(input,Number(input)));
            if(msg.ContainsKey("island") && (bool)msg["island"]) {
                Island.Show(msg,()=>Parse(Read(input,Number(input))),value=>Send(output,-1,value));return;
            }
            string id=msg["id"] as string;
            if(id==null || !Regex.IsMatch(id,@"^\d{17,20}$")) return;
            for(int i=0;i<10;i++) {
                pipe=new NamedPipeClientStream(".","discord-ipc-"+i,PipeDirection.InOut,PipeOptions.Asynchronous,System.Security.Principal.TokenImpersonationLevel.Identification);
                try {pipe.Connect(80);channel=i;break;} catch(IOException) {} catch(TimeoutException) {}
                pipe.Dispose();pipe=null;
            }
            if(pipe==null) { Status("offline");return; }
            Send(pipe,0,new {v=1,client_id=id});
            new Thread(Receive){IsBackground=true}.Start();
            if(!ready.WaitOne(9000)) { Status("timeout");return; }
            int pid=Process.GetCurrentProcess().Id;
            for(;;) {
                if((string)msg["id"]!=id) return;
                if(msg.ContainsKey("clear") && (bool)msg["clear"]){
                    closing=true;pending=null;
                    Send(pipe,1,new {cmd="SET_ACTIVITY",args=new {pid,activity=(object)null},nonce=Guid.NewGuid().ToString()});
                    return;
                }
                var activity=msg["activity"] as Dictionary<string,object>;
                if(activity==null || !activity.ContainsKey("details"))return;
                var request=new Request(msg.ContainsKey("request")?Convert.ToInt32(msg["request"]):0,
                    activity);
                pending=request;
                Send(pipe,1,new {cmd="SET_ACTIVITY",args=new {pid,activity},nonce=request.Nonce});
                msg=Parse(Read(input,Number(input)));
            }
        } catch(EndOfStreamException) {
            // Chrome closed the port. Explicitly clear this process's activity.
            if(pipe!=null && pipe.IsConnected && pending!=null)try{
                closing=true;pending=null;
                Send(pipe,1,new {cmd="SET_ACTIVITY",args=new {pid=Process.GetCurrentProcess().Id,activity=(object)null},nonce=Guid.NewGuid().ToString()});
            }catch{}
        } catch {try{Status("offline");}catch{}}
        finally { if(pipe!=null)pipe.Dispose(); }
    }
}
