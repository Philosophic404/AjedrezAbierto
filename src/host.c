// SPDX-License-Identifier: AGPL-3.0-only
// Ajedrez Abierto. Only loopback, per-session URLs, no filesystem endpoints.
#ifdef _WIN32
typedef unsigned long long Sock;
typedef unsigned short W;
#define BAD ((Sock)-1)
extern void ExitProcess(unsigned);
extern void *GetStdHandle(int);
extern int WriteFile(void*,const void*,unsigned,unsigned*,void*);
extern int ReadFile(void*,void*,unsigned,unsigned*,void*);
extern unsigned GetEnvironmentVariableW(const W*, W*,unsigned);
extern long long ShellExecuteA(void*,const char*,const char*,void*,void*,int);
extern int BCryptGenRandom(void*,unsigned char*,unsigned,unsigned);
extern int WSAStartup(unsigned short,void*);
extern Sock socket(int,int,int),accept(Sock,void*,void*);
extern int closesocket(Sock),setsockopt(Sock,int,int,const void*,int);
extern int bind(Sock,void*,int),getsockname(Sock,void*,int*),listen(Sock,int);
extern int recv(Sock,void*,int,int),send(Sock,const void*,int,int);
static unsigned char wsa[1024];
static W path[32768];
typedef int AddrLength;
#else
#define _POSIX_C_SOURCE 200809L
#include <sys/socket.h>
#include <sys/time.h>
#include <sys/random.h>
#include <unistd.h>
#include <stdlib.h>
#include <signal.h>
#include <stdio.h>
typedef int Sock;
typedef socklen_t AddrLength;
#define BAD (-1)
#define closesocket close
#endif
typedef struct Connection Connection;
typedef struct Stmt Stmt;
#ifdef _WIN32
extern int sqlite3_open16(const void*,Connection**);
#else
extern int sqlite3_open(const char*,Connection**);
#endif
extern int sqlite3_exec(Connection*,const char*,void*,void*,void*);
extern int sqlite3_prepare_v2(Connection*,const char*,int,Stmt**,const char**);
extern int sqlite3_step(Stmt*),sqlite3_column_bytes(Stmt*,int),sqlite3_finalize(Stmt*);
extern int sqlite3_bind_text(Stmt*,int,const char*,int,void*);
extern int sqlite3_close(Connection*),sqlite3_changes(Connection*);
extern const unsigned char *sqlite3_column_text(Stmt*,int);
static Connection* db;
static int quit,maia;
static char base[40]="/",url[120],host[40];
#define LIMIT (8*1024*1024)
static char request[LIMIT+16385];

static int len(const char *s){int n=0;while(s[n])n++;return n;}
static int starts(const char *s,const char *p){
    while(*p)if(*p++!=*s++)return 0;
    return 1;
}
static int eq(const char*a,const char*b){return starts(a,b)&&!a[len(b)];}
static char* find(char *s,const char *p){while(*s){if(starts(s,p))return s;s++;}return 0;}
static char* append(char *out,const char *s){while(*s)*out++=*s++;*out=0;return out;}
static char* number(char *out,unsigned n){
    if(n>9)out=number(out,n/10);
    *out++='0'+n%10;*out=0;return out;
}
static void say(const char *s,int channel){
#ifdef _WIN32
    unsigned n;WriteFile(GetStdHandle(channel==1?-11:-12),s,len(s),&n,0);
#else
    fputs(s,channel==1?stdout:stderr);fflush(channel==1?stdout:stderr);
#endif
}
static int getbyte(void){
#ifdef _WIN32
    unsigned n;unsigned char k;return ReadFile(GetStdHandle(-10),&k,1,&n,0)&&n?k:-1;
#else
    return getchar();
#endif
}
static int env(const char *key){
#ifdef _WIN32
    W name[64],val[4];int i=0;
    for(;key[i]&&i<63;i++)name[i]=key[i];
    name[i]=0;return GetEnvironmentVariableW(name,val,4)==1&&val[0]=='1';
#else
    const char *v=getenv(key);return v&&eq(v,"1");
#endif
}
static int storage(void){
#ifdef _WIN32
    unsigned n=GetEnvironmentVariableW((W*)L"LOCALAPPDATA",path,32768);
    if(!n||n>32720)return 0;
    const char *name="\\AjedrezAbierto.sqlite3";
    while(*name)path[n++]=*name++;
    path[n]=0;
    if(sqlite3_open16(path,&db))return 0;
#else
    char path[8192];const char *dir=getenv("HOME");
    if(!dir||!*dir||len(dir)>8100)return 0;
    append(append(path,dir),"/.ajedrez-abierto.sqlite3");
    if(sqlite3_open(path,&db))return 0;
#endif
    return !sqlite3_exec(db,"CREATE TABLE IF NOT EXISTS profile(id INTEGER PRIMARY KEY, data TEXT NOT NULL, revision INTEGER NOT NULL);INSERT OR IGNORE INTO profile VALUES(1,'{}',0);",0,0,0);
}
static void transmit(Sock sock,const char *buf,int n){
    while(n>0){int k=send(sock,buf,n,0);if(k<=0)break;buf+=k;n-=k;}
}
static void response(Sock sock,int code,const char *mime,const char*data,int n){
    char h[800];char *p=append(h,"HTTP/1.1 ");
    p=append(number(p,code),code==200?" OK\r\n":" Error\r\n");
    p=append(append(p,"Content-Type: "),mime);
    p=append(p,"\r\nConnection: close\r\nX-Content-Type-Options: nosniff\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Frame-Options: DENY\r\nContent-Security-Policy: default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' https://lichess.org; img-src 'self' data:\r\nContent-Length: ");
    append(number(p,n),"\r\n\r\n");transmit(sock,h,len(h));transmit(sock,data,n);
}
static void msg(Sock s,int status,const char *str){response(s,status,"text/plain; charset=utf-8",str,len(str));}
static void profile(Sock s){
    Stmt *st=0;
    if(!sqlite3_prepare_v2(db,"SELECT data FROM profile WHERE id=1",-1,&st,0)&&sqlite3_step(st)==100){
        const char *data=(const char*)sqlite3_column_text(st,0);
        response(s,200,"application/json",data,sqlite3_column_bytes(st,0));
    }else msg(s,500,"sqlite");
    sqlite3_finalize(st);
}
static void persist(Sock s,char *data,int n,const char *revision){
    if(!n||*data!='{'||data[n-1]!='}'||!*revision||len(revision)>12){msg(s,400,"formato");return;}
    Stmt *st=0;
    int ok=!sqlite3_prepare_v2(db,"UPDATE profile SET data=?, revision=revision+1 WHERE id=1 AND revision=?",-1,&st,0)
        &&!sqlite3_bind_text(st,1,data,n,0)&&!sqlite3_bind_text(st,2,revision,-1,0)&&sqlite3_step(st)==101;
    sqlite3_finalize(st);
    if(!ok)msg(s,500,"sqlite");else if(!sqlite3_changes(db))msg(s,409,"conflicto");else msg(s,200,"ok");
}
static void prediction(Sock s,char *data,int n){
    if(!maia||n>5000||n<3){msg(s,400,"maia");return;}
    for(int i=0;i<n;i++){
        char c=data[i];
        if(!(c==' '||(c>='0'&&c<='9')||(c>='a'&&c<='h')||c=='n'||c=='q'||c=='r')){msg(s,400,"datos");return;}
    }
    say(data,1);say("\n",1);
    char line[32];int i=0,k;
    while((k=getbyte())>=0&&k!=10){if(i<30&&k!=13)line[i++]=k;}
    line[i]=0;
    if(i==4||i==5)msg(s,200,line);else msg(s,503,"maia");
}
#include "routes.h"
static char* header(char *s,const char *name){
    for(;s&&*s;){
        char *v=s;const char *p=name;
        while(*p&&*v&&((*v|32)==(*p|32))){p++;v++;}
        if(!*p&&*v==':'){v++;while(*v==' ')v++;return v;}
        s=find(s,"\r\n");if(s)s+=2;
    }return 0;
}
static int matches(char *value,const char *str){
    return value&&starts(value,str)&&(value[len(str)]=='\r'||!value[len(str)]);
}
static void handle(Sock s){
#ifdef _WIN32
    unsigned timeout=1300;
    setsockopt(s,65535,4102,&timeout,4);setsockopt(s,65535,4101,&timeout,4);
#else
    struct timeval timeout={1,300000};
    setsockopt(s,SOL_SOCKET,SO_RCVTIMEO,&timeout,sizeof timeout);setsockopt(s,SOL_SOCKET,SO_SNDTIMEO,&timeout,sizeof timeout);
#endif
    int got=0;char *end=0;
    while(got<16384){
        int n=recv(s,request+got,16384-got,0);if(n<=0)return;
        got+=n;request[got]=0;end=find(request,"\r\n\r\n");if(end)break;
    }
    if(!end){msg(s,400,"headers");return;}
    *end=0;char*body=end+4;char*headers=find(request,"\r\n");
    if(!headers){msg(s,400,"invalid");return;}
    *headers=0;headers+=2;
    int post=starts(request,"POST ");
    if((!post&&!starts(request,"GET "))||!matches(header(headers,"Host"),host)){msg(s,403,"host");return;}
    char *route=request+(post?5:4),*space=find(route," ");
    if(!space){msg(s,400,"ruta");return;}
    *space=0;
    if(!starts(route,base)){msg(s,404,"ruta");return;}
    route+=len(base);
    if(!post){
        if(eq(route,"profile"))profile(s);
        else if(eq(route,"engines"))msg(s,200,maia?"maia":"stockfish");
        else if(!asset(s,route))msg(s,404,"ruta");
        return;
    }
    char origin[80];append(append(origin,"http://"),host);
    if(!matches(header(headers,"Origin"),origin)||!matches(header(headers,"X-Ajedrez"),"1")){msg(s,403,"origen");return;}
    char *size=header(headers,"Content-Length");int n=0;
    if(!size){msg(s,411,"size");return;}
    while(*size>='0'&&*size<='9'){n=10*n+*size++-'0';if(n>LIMIT){msg(s,413,"size");return;}}
    int have=got-(int)(body-request);
    while(have<n){int r=recv(s,body+have,n-have,0);if(r<=0)return;have+=r;}
    body[n]=0;
    if(starts(route,"save/"))persist(s,body,n,route+5);
    else if(eq(route,"maia"))prediction(s,body,n);
    else if(eq(route,"quit")){quit=1;msg(s,200,"ok");}
    else msg(s,404,"ruta");
}
static int run(void){
    unsigned char random[16];
#ifdef _WIN32
    if(WSAStartup(514,wsa)||BCryptGenRandom(0,random,16,2))return 1;
#else
    signal(SIGPIPE,SIG_IGN);signal(SIGCHLD,SIG_IGN);
    if(getrandom(random,16,0)!=16)return 1;
#endif
    if(!storage()){say("No se pudo abrir la base de datos local.\n",2);return 2;}
    Sock server=socket(2,1,6);if(server==BAD)return 3;
    unsigned char addr[16]={2,0,0,0,127,0,0,1};
    AddrLength n=16;
    if(bind(server,(void*)addr,16)||getsockname(server,(void*)addr,&n)||listen(server,12))return 4;
    number(append(host,"127.0.0.1:"),addr[2]*256+addr[3]);
    const char *hex="0123456789abcdef";
    for(int i=0;i<16;i++){base[i*2+1]=hex[random[i]>>4];base[i*2+2]=hex[random[i]&15];}
    base[33]='/';
    append(append(append(url,"http://"),host),base);
    maia=env("AJEDREZ_MAIA");
    say("Ajedrez Abierto 0.1.0 | Entrenador local\n",2);say(url,2);
    say("\nDeja esta ventana abierta. Para terminar, usa Salir en la aplicacion.\n",2);
    if(!env("AJEDREZ_HEADLESS")){
#ifdef _WIN32
        ShellExecuteA(0,"open",url,0,0,1);
#else
        if(!fork()){closesocket(server);execlp("xdg-open","xdg-open",url,(char*)0);_exit(1);}
#endif
    }
    while(!quit){Sock s=accept(server,0,0);if(s==BAD)break;handle(s);closesocket(s);}
    closesocket(server);sqlite3_close(db);return 0;
}
#ifdef _WIN32
void start(void){ExitProcess(run());}
#else
#include <sys/stat.h>
int main(void){umask(0077);return run();}
#endif
