#pragma once
#include "hour_decoder.h"
namespace AD {
// Exact V3 timestamps; part indices refer to the unchanged MQTT archive.
struct HighlightSpec { const char *utc; uint8_t part; };
constexpr HighlightSpec HIGHLIGHTS[]={
  {"2018-03-09T08:00:00Z",1},
  {"2018-05-12T20:00:00Z",3},
  {"2018-06-03T19:00:00Z",5},
  {"2018-06-27T00:00:00Z",6},
  {"2018-07-09T23:00:00Z",7},
  {"2018-08-16T22:00:00Z",9},
  {"2018-09-04T23:00:00Z",11},
  {"2018-09-28T19:00:00Z",12},
  {"2018-11-21T19:00:00Z",15},
  {"2018-12-09T13:00:00Z",16},
  {"2019-01-15T07:00:00Z",18},
  {"2019-02-23T20:00:00Z",21},
  {"2019-04-10T16:00:00Z",24},
  {"2019-05-21T23:00:00Z",28},
  {"2019-06-05T21:00:00Z",30},
  {"2019-06-29T01:00:00Z",33},
  {"2019-07-29T23:00:00Z",38},
  {"2019-08-23T01:00:00Z",40},
  {"2019-10-22T17:00:00Z",46},
  {"2019-11-24T17:00:00Z",47},
  {"2020-02-01T14:00:00Z",50},
  {"2020-03-24T19:00:00Z",51},
  {"2020-04-12T20:00:00Z",54},
  {"2020-05-14T21:00:00Z",56},
  {"2020-06-10T00:00:00Z",59},
  {"2020-07-12T00:00:00Z",61},
  {"2020-08-14T20:00:00Z",65},
  {"2020-09-09T23:00:00Z",67},
  {"2020-10-16T18:00:00Z",69},
  {"2020-11-22T12:00:00Z",71},
  {"2021-02-05T14:00:00Z",75},
  {"2021-03-13T13:00:00Z",76},
  {"2021-04-13T19:00:00Z",77},
  {"2021-04-27T20:00:00Z",77},
  {"2021-06-13T02:00:00Z",80},
  {"2021-07-14T01:00:00Z",82},
  {"2021-08-28T21:00:00Z",84},
  {"2021-09-14T19:00:00Z",85},
  {"2021-10-20T18:00:00Z",87},
  {"2021-11-11T17:00:00Z",88},
  {"2022-01-14T14:00:00Z",90},
  {"2022-03-03T18:00:00Z",92},
  {"2022-03-25T23:00:00Z",92},
  {"2022-06-16T22:00:00Z",95},
  {"2022-07-16T00:00:00Z",96},
  {"2022-09-02T20:00:00Z",99},
  {"2022-09-15T11:00:00Z",99},
  {"2022-10-07T14:00:00Z",101},
  {"2022-11-02T17:00:00Z",103},
  {"2022-11-30T07:00:00Z",103},
  {"2023-01-12T08:00:00Z",106},
  {"2023-01-28T16:00:00Z",106},
  {"2023-02-12T17:00:00Z",108},
  {"2023-02-27T12:00:00Z",109},
  {"2023-03-15T08:00:00Z",110},
  {"2023-04-03T12:00:00Z",112},
  {"2023-04-15T20:00:00Z",112},
  {"2023-04-28T16:00:00Z",113},
  {"2023-05-09T01:00:00Z",114},
  {"2023-05-19T00:00:00Z",115},
 };
constexpr int HIGHLIGHT_COUNT=sizeof(HIGHLIGHTS)/sizeof(HIGHLIGHTS[0]);
constexpr uint8_t HIGHLIGHT_PARTS[]={1,3,5,6,7,9,11,12,15,16,18,21,24,28,30,33,38,40,46,47,50,51,54,56,59,61,65,67,69,71,75,76,77,80,82,84,85,87,88,90,92,95,96,99,101,103,106,108,109,110,112,113,114,115};
constexpr int HIGHLIGHT_PART_COUNT=sizeof(HIGHLIGHT_PARTS)/sizeof(HIGHLIGHT_PARTS[0]);
// Only one chunk is needed per V3 timestamp, verified during build.
// The original decoder holds the final hour as carry; include it explicitly.
// Do not carry across non-consecutive chunks. Verify original chunk length and CRC.
inline bool extractHighlights(HourDecoder &d,int part,const uint8_t *bytes,size_t len,HourFrame *out,size_t &n){
  n=0;d.count=d.read=0;clearHour(d.carry);
  if(!d.decode(part,bytes,len))return false;
  for(int k=0;k<HIGHLIGHT_COUNT;k++){
    if(HIGHLIGHTS[k].part!=part)continue;
    bool found=false;
    for(size_t j=0;j<d.count;j++)if(strcmp(d.frames[j].utc,HIGHLIGHTS[k].utc)==0){out[n++]=d.frames[j];found=true;break;}
    if(!found&&strcmp(d.carry.utc,HIGHLIGHTS[k].utc)==0){out[n++]=d.carry;found=true;}
    if(!found){n=0;return false;}
  }
  return n>0;
}
}
