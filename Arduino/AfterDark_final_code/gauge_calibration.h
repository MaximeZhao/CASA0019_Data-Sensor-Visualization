#pragma once
#include <stdint.h>
namespace GaugeCal {
constexpr int N=9;
constexpr int32_t TICKS[N]={0,100,250,500,1000,5000,10000,20000,50000};
constexpr int LOW_US=600,HIGH_US=2400;
inline bool valid(const uint16_t *p,int lo=LOW_US,int hi=HIGH_US){
  for(int i=0;i<N;i++)if(p[i]<lo||p[i]>hi)return false;
  bool up=p[1]>p[0];
  for(int i=1;i<N;i++)if(up?p[i]<=p[i-1]:p[i]>=p[i-1])return false;
  return true;
}
// Count-to-pulse interpolation, valid for either direction. Caller validates table.
inline int pulse(int32_t count,const uint16_t *p){
  if(count<=0)return p[0];if(count>=TICKS[N-1])return p[N-1];
  for(int i=0;i<N-1;i++)if(count<=TICKS[i+1]){
    int32_t span=TICKS[i+1]-TICKS[i];
    int64_t num=(int64_t)((int)p[i+1]-(int)p[i])*(count-TICKS[i]);
    return p[i]+(int)((num+(num>=0?span/2:-span/2))/span);
  }return p[N-1];
}
inline int knobPulse(int adc,int lo,int hi){if(adc<0)adc=0;if(adc>4095)adc=4095;return lo+((hi-lo)*adc+2047)/4095;}
}

// Defined in header before Arduino-generated sketch prototypes.
struct GaugeDraft { uint16_t lo,hi,step,points[GaugeCal::N]; };
