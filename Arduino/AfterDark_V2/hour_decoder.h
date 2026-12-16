#pragma once
#include <stdint.h>
#include <stddef.h>
#include <string.h>
#include "hour_index.h"
namespace AD {
struct HourFrame { char utc[21]; int32_t counts[10]; };
inline void clearHour(HourFrame &f){f.utc[0]=0;for(auto &n:f.counts)n=-1;}
inline int32_t hourTotal(const HourFrame &f){int32_t s=0;bool any=false;for(auto n:f.counts)if(n>=0){s+=n;any=true;}return any?s:-1;}
inline uint32_t crc32(const uint8_t *p,size_t n){uint32_t c=~0u;while(n--){c^=*p++;for(int b=0;b<8;b++)c=(c>>1)^(0xedb88320u & (0u-(c&1u)));}return ~c;}
struct Cursor {
 const char *p,*end;
 bool take(char c){if(p==end||*p!=c)return false;++p;return true;}
 bool quoted(const char *&start,size_t &len){if(!take('"'))return false;start=p;while(p!=end&&*p!='"')++p;len=p-start;return take('"');}
 bool number(int32_t &n){if(p==end||*p<'0'||*p>'9')return false;n=0;while(p!=end&&*p>='0'&&*p<='9'){if(n>(2147483647-(*p-'0'))/10)return false;n=n*10+(*p++-'0');}return true;}
};
// One exact archive chunk at a time. Carry the unfinished UTC hour across chunk boundaries.
// CRC is an integrity/version guard, not cryptographic authentication.
struct HourDecoder {
 HourFrame carry{},frames[HOUR_MAX_ROWS+1]; size_t count=0,read=0;
 HourDecoder(){clearHour(carry);}
 bool decode(int partIndex,const uint8_t *data,size_t len){
  if(read!=count||partIndex<0||partIndex>=HOUR_PART_COUNT)return false;
  const HourPart &part=HOUR_PARTS[partIndex];
  if(len!=part.bytes||crc32(data,len)!=part.crc)return false;
  const char *p=reinterpret_cast<const char*>(data),*end=p+len;
  const char marker[]="\"rows\":["; const size_t k=sizeof(marker)-1;
  while(size_t(end-p)>=k&&memcmp(p,marker,k)!=0)++p;
  if(size_t(end-p)<k)return false;
  Cursor c{p+k,end}; HourFrame next=carry;size_t out=0;
  for(unsigned r=0;r<part.rows;r++){
   if(r&&!c.take(','))return false;
   const char *stamp,*local;size_t sl,ll;int32_t node,source,num;
   if(!c.take('[')||!c.quoted(stamp,sl)||sl!=20||!c.take(',')||!c.quoted(local,ll)||!c.take(',')||!c.number(node)||node<1||node>10||!c.take(',')||!c.number(source)||!c.take(',')||!c.number(num))return false;
   // Remaining fields are numeric species data; retained raw archive is unchanged.
   while(c.p!=c.end&&*c.p!=']')++c.p;
   if(!c.take(']'))return false;
   if(next.utc[0]&&memcmp(stamp,next.utc,20)<0)return false;
   if(!next.utc[0]||memcmp(stamp,next.utc,20)!=0){
    if(next.utc[0]){if(out>=HOUR_MAX_ROWS+1)return false;frames[out++]=next;}
    clearHour(next);memcpy(next.utc,stamp,20);next.utc[20]=0;
   }
   if(next.counts[node-1]!=-1)return false;
   next.counts[node-1]=num;
  }
  if(!c.take(']')||!c.take('}')||c.p!=end)return false;
  if(partIndex==HOUR_PART_COUNT-1&&next.utc[0]){if(out>=HOUR_MAX_ROWS+1)return false;frames[out++]=next;clearHour(next);}
  carry=next;count=out;read=0;return true;
 }
};
}
