#pragma once
#include <stdint.h>
#include <math.h>
#include "monthly_data.h"
namespace AD {
constexpr int32_t TICKS[]={0,50,100,250,500,1000,2000,5000,10000,20000,50000};
inline int monthIndex(int y,int m){if(y<2018||y>2023||m<1||m>12)return -1;int i=(y-2018)*12+m-2;return i>=0&&i<MONTH_COUNT?i:-1;}
inline int year(int i){return 2018+(i+1)/12;}
inline int month(int i){return 1+(i+1)%12;}
inline int32_t total(int i){int32_t sum=0;bool any=false;for(int n=0;n<10;n++)if(MONTH_DATA[i][n]>=0){sum+=MONTH_DATA[i][n];any=true;}return any?sum:-1;}
inline int32_t selected(int i,int node){return node==0?total(i):MONTH_DATA[i][node-1];}
// Physical menu availability; recorded zero is valid, negative means missing.
inline int nearestRecorded(int node,int preferred,int yearFilter=0){
  if(node<0||node>10)return -1;
  if(preferred<0)preferred=0;
  int best=-1,dist=MONTH_COUNT+1;
  for(int i=0;i<MONTH_COUNT;i++)if((!yearFilter||year(i)==yearFilter)&&selected(i,node)>=0){
    int d=i-preferred;if(d<0)d=-d;if(d<dist){best=i;dist=d;}
  }return best;
}
inline int recordedYears(int node,int *out){
  if(node<0||node>10)return 0;
  int n=0;for(int i=0;i<MONTH_COUNT;i++)if(selected(i,node)>=0){int y=year(i);if(!n||out[n-1]!=y)out[n++]=y;}return n;
}
inline int recordedMonths(int node,int y,int *out){
  if(node<0||node>10)return 0;
  int n=0;for(int i=0;i<MONTH_COUNT;i++)if(year(i)==y&&selected(i,node)>=0)out[n++]=month(i);return n;
}
// Position in permille, piecewise linear, equal angular distance per segment.
inline int position(int32_t n){if(n<=0)return 0;if(n>=50000)return 1000;for(int i=0;i<10;i++)if(n<TICKS[i+1])return 100*i+(int)((100LL*(n-TICKS[i])+(TICKS[i+1]-TICKS[i])/2)/(TICKS[i+1]-TICKS[i]));return 1000;}
// 32 duty steps, minimum visible duty for a positive recorded count.
inline uint8_t duty(int32_t n){if(n<=0)return 0;int d=(position(n)*32+500)/1000;return d<3?3:d;}
// V3 original Python score: log1p(count), P95 node-hour cap 137.
inline uint8_t hourLevel(int32_t n){if(n<=0)return 0;if(n>=137)return 100;return (uint8_t)floor(100.0*log1p((double)n)/log1p(137.0)+0.5);}
inline uint8_t hourDuty(int32_t n){if(n<=0)return 0;int d=(hourLevel(n)*32+50)/100;return d<1?1:d;}
inline int pulse(int pos,int zero,int max){return zero+(int)((int64_t)(max-zero)*pos/1000);}
}
