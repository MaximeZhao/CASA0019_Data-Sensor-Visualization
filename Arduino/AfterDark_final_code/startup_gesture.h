#pragma once
#include <stdint.h>

// One-shot software wake gesture. This is an ADC estimate, not an encoder angle.
namespace StartupGesture {
constexpr int POT_TRAVEL_DEG = 270; // assumed full usable potentiometer travel
constexpr int WAKE_DEG = 20;
constexpr int ADC_MAX = 4095;
constexpr uint32_t HOLD_MS = 150;
struct Gate {
  int origin, filtered;
  bool above=false, awake=false;
  uint32_t since=0;
  explicit Gate(int initial):origin(initial),filtered(initial){}
  bool update(int sample, uint32_t now){
    if(awake)return true;
    filtered=(filtered*3+sample+2)/4;
    int delta=filtered-origin;if(delta<0)delta=-delta;
    if(delta*POT_TRAVEL_DEG > WAKE_DEG*ADC_MAX){
      if(!above){above=true;since=now;}
      if(now-since>=HOLD_MS)awake=true;
    }else above=false;
    return awake;
  }
};
}
