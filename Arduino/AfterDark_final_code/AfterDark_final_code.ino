// AFTER DARK — 202 Group Found | CASA0019 | ESP32-S3-Zero | final code
// Arduino-ESP32 core 3.x / 4.0.x; native USB CDC; no UART0 Serial0 (GPIO43/44 are LEDs).
#include <Arduino.h>
#include <Wire.h>
#include <Preferences.h>
#include "gauge_calibration.h"
#include "startup_gesture.h"
#include <esp_arduino_version.h>
#include <soc/soc.h>
#include <soc/gpio_reg.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <freertos/task.h>
#include <stdio.h>
#include <string.h>
#include "config.h"
#include "model.h"
#include "highlight_playback.h"
#if ESP_ARDUINO_VERSION_MAJOR != 3 && !(ESP_ARDUINO_VERSION_MAJOR == 4 && ESP_ARDUINO_VERSION_MINOR == 0)
#error Select Espressif Arduino ESP32 core 3.x or 4.0.x
#endif
#if !defined(CONFIG_IDF_TARGET_ESP32S3)
#error Select ESP32S3 Dev Module (not ESP32-C3 or original ESP32)
#endif
#if !defined(ARDUINO_USB_CDC_ON_BOOT) || !ARDUINO_USB_CDC_ON_BOOT
#error Enable USB CDC On Boot: Enabled (GPIO43/44 are LED pins)
#endif
#if __has_include("secrets.h")
#include "secrets.h"
#endif
#ifndef AFTERDARK_ENABLE_MQTT
#define AFTERDARK_ENABLE_MQTT 0
#endif
#if AFTERDARK_ENABLE_MQTT
#include <WiFi.h>
#include <PubSubClient.h>
#endif

// All ten LED channels are timer-driven software PWM; servo is dedicated LEDC.
// 32 phases at 125 us = 250 Hz. No delays, allocation, Serial or floating point in ISR.
constexpr uint32_t MASK_LO=(1UL<<3)|(1UL<<4)|(1UL<<5)|(1UL<<6)|(1UL<<7)|(1UL<<11)|(1UL<<12)|(1UL<<13);
constexpr uint32_t MASK_HI=(1UL<<(43-32))|(1UL<<(44-32));
DRAM_ATTR static volatile uint32_t maskLo[32]={}, maskHi[32]={};
DRAM_ATTR static volatile uint8_t phase=0;
static portMUX_TYPE pwmMux=portMUX_INITIALIZER_UNLOCKED;
hw_timer_t *pwmTimer=nullptr;
bool pwmOK=false,servoOK=false;
void ARDUINO_ISR_ATTR pwmISR(){
  portENTER_CRITICAL_ISR(&pwmMux);
  const uint32_t lo=maskLo[phase],hi=maskHi[phase];phase=(phase+1)&31;
  REG_WRITE(GPIO_OUT_W1TC_REG,MASK_LO & ~lo);REG_WRITE(GPIO_OUT1_W1TC_REG,MASK_HI & ~hi);
  REG_WRITE(GPIO_OUT_W1TS_REG,lo);REG_WRITE(GPIO_OUT1_W1TS_REG,hi);
  portEXIT_CRITICAL_ISR(&pwmMux);
}
void writeLEDDuty(const uint8_t *d){
  uint32_t lo[32]={},hi[32]={};
  for(int i=0;i<10;i++)for(int p=0;p<d[i]&&p<32;p++){
    if(LED_PINS[i]<32)lo[p]|=1UL<<LED_PINS[i];else hi[p]|=1UL<<(LED_PINS[i]-32);
  }
  if(!pwmOK){for(int i=0;i<10;i++)digitalWrite(LED_PINS[i],LOW);return;}
  portENTER_CRITICAL(&pwmMux);for(int p=0;p<32;p++){maskLo[p]=lo[p];maskHi[p]=hi[p];}portEXIT_CRITICAL(&pwmMux);
}
// Match V3: 2 PWM steps per 25 ms; maximum full-scale fade 400 ms.
uint8_t currentDuty[10]={},targetDuty[10]={};uint32_t lastFade=0;
void setLEDs(const uint8_t *d){memcpy(currentDuty,d,10);memcpy(targetDuty,d,10);writeLEDDuty(currentDuty);}
void fadeTo(const uint8_t *d){memcpy(targetDuty,d,10);lastFade=millis();}
void serviceFade(uint32_t now){if(now-lastFade<25)return;lastFade=now;bool changed=false;for(int i=0;i<10;i++){int delta=(int)targetDuty[i]-currentDuty[i];if(delta){currentDuty[i]=(uint8_t)(currentDuty[i]+(delta>2?2:delta< -2?-2:delta));changed=true;}}if(changed)writeLEDDuty(currentDuty);}
void initOutputs(){
  for(auto p:LED_PINS){pinMode(p,OUTPUT);digitalWrite(p,LOW);}
  pwmTimer=timerBegin(1000000);
  if(pwmTimer){timerAttachInterrupt(pwmTimer,&pwmISR);pwmOK=true;timerAlarm(pwmTimer,125,true,0);}
  else Serial.println("WARN: timer unavailable; LEDs kept off");
  if(ENABLE_SERVO){servoOK=ledcAttach(SERVO_PIN,50,14);if(!servoOK)Serial.println("WARN: servo PWM failed");}
}
int servoNow=1500,servoTarget=1500;
bool servoEnabled=false;
uint32_t lastServo=0;
void writeServo(int us){if(servoOK&&servoEnabled)ledcWrite(SERVO_PIN,(uint32_t)((constrain(us,GaugeCal::LOW_US,GaugeCal::HIGH_US)*16384L+10000)/20000));}
// Legacy CAL percentages stay raw. Only the physical count-to-pulse mapping changes.
uint16_t gaugeSaved[GaugeCal::N]={};bool gaugeSavedOK=false;
void targetGauge(int pos){servoTarget=gaugeSavedOK?AD::pulse(pos,gaugeSaved[0],gaugeSaved[GaugeCal::N-1]):AD::pulse(pos,SERVO_ZERO_US,SERVO_MAX_US);}
// When enabling normal PWM, never issue a pulse outside the calibrated endpoints.
void enableSavedGauge(){
  servoEnabled=gaugeSavedOK&&servoOK;
  if(!servoEnabled)return;
  int a=gaugeSaved[0],b=gaugeSaved[GaugeCal::N-1];
  int lo=a<b?a:b,hi=a>b?a:b;
  if(servoNow<lo)servoNow=lo;if(servoNow>hi)servoNow=hi;
  servoTarget=servoNow;writeServo(servoNow);
}
void targetCountGauge(int32_t count){if(gaugeSavedOK)servoTarget=GaugeCal::pulse(count,gaugeSaved);else targetGauge(AD::position(count));}
void loadGauge(){
  Preferences p;if(!p.begin("ad-gauge",true))return;
  // New key prevents automatically trusting wide tables from the unprotected V6.8.
  gaugeSavedOK=false;
  if(p.getBytesLength("ticks9v2")!=0){
    if(p.getBytesLength("ticks9v2")==sizeof gaugeSaved && p.getBytes("ticks9v2",gaugeSaved,sizeof gaugeSaved)==sizeof gaugeSaved)gaugeSavedOK=GaugeCal::valid(gaugeSaved);
  }else if(p.getBytesLength("ticks9v1")==sizeof gaugeSaved && p.getBytes("ticks9v1",gaugeSaved,sizeof gaugeSaved)==sizeof gaugeSaved){
    gaugeSavedOK=GaugeCal::valid(gaugeSaved,1000,2000);
  }
  p.end();if(gaugeSavedOK){Serial.println("Gauge: saved 9-point calibration loaded");}
}
void serviceServo(uint32_t now){if(!servoEnabled||now-lastServo<20)return;lastServo=now;int delta=servoTarget-servoNow;if(delta>12)delta=12;if(delta< -12)delta=-12;if(delta){servoNow+=delta;writeServo(servoNow);}}

// Direct I2C driver for the Waveshare LCD1602 RGB (AiP31068 + PCA9633).
constexpr uint8_t LCD_ADDR=0x3E, RGB_ADDR=0x60;
bool lcdOK=false,rgbOK=false;
void pairWrite(uint8_t addr,uint8_t reg,uint8_t val){Wire.beginTransmission(addr);Wire.write(reg);Wire.write(val);Wire.endTransmission();}
void lcdCmd(uint8_t cmd){if(!lcdOK)return;pairWrite(LCD_ADDR,0x80,cmd);if(cmd==1||cmd==2)delay(2);else delayMicroseconds(50);}
void lcdRow(int row,const char *text){if(!lcdOK)return;lcdCmd(row?0xC0:0x80);Wire.beginTransmission(LCD_ADDR);Wire.write((uint8_t)0x40);size_t len=strlen(text);for(int i=0;i<16;i++)Wire.write((uint8_t)(i<len?text[i]:' '));Wire.endTransmission();}
void initLCD(bool dark){Wire.begin(SDA_PIN,SCL_PIN,100000);Wire.setTimeOut(30);delay(60);Wire.beginTransmission(LCD_ADDR);lcdOK=Wire.endTransmission()==0;Wire.beginTransmission(RGB_ADDR);rgbOK=Wire.endTransmission()==0;Serial.printf("LCD 0x3E: %s / RGB 0x60: %s\n",lcdOK?"OK":"not found",rgbOK?"OK":"not found");if(rgbOK){pairWrite(RGB_ADDR,0,0);pairWrite(RGB_ADDR,1,0);pairWrite(RGB_ADDR,8,0xAA);pairWrite(RGB_ADDR,4,dark?0:30);pairWrite(RGB_ADDR,3,dark?0:100);pairWrite(RGB_ADDR,2,dark?0:180);}if(lcdOK){lcdCmd(0x28);delay(5);lcdCmd(0x28);lcdCmd(dark?0x08:0x0C);lcdCmd(1);lcdCmd(6);}}
void screen(const char *a,const char *b){lcdRow(0,a);lcdRow(1,b);}

struct Selection{int index;int node;};
struct Message{char text[640];};
QueueHandle_t outgoing=nullptr,incoming=nullptr,hourQueue=nullptr;
AD::HourFrame activeHour{};
bool haveHour=false;
AD::HourFrame highlightCache[AD::HIGHLIGHT_COUNT];
int cachedHighlights=0, nextHighlight=0, activeHighlight=-1;
int frame=0,node=0; // 0 = all recorded nodes
bool startup=true,autoMode=true,diagnostic=false;
int field=-1; // -1 display; 0 NODE,1 YEAR,2 MONTH
int draftYear=2018,draftMonth=2,draftNode=0;
uint32_t bootAt=0,frameAt=0;
int testStep=-1;
void serviceSelfTest(uint32_t now){
  int step=(int)((now-bootAt)/(SELF_TEST_MS/10));
  if(step>=10||step==testStep)return;
  testStep=step;uint8_t d[10]={};d[step]=SELF_TEST_DUTY;setLEDs(d);
}
void beginSelfTest(){bootAt=millis();testStep=-1;serviceSelfTest(bootAt);}
int filtered=0,entryPot=0,lastBin=-1;bool potArmed=false;uint32_t potAt=0;
bool dirty=true;

void publishState(){
  int32_t n=AD::selected(frame,node),t=AD::total(frame);
  Message msg{};char counts[150]={},levels[80]={};size_t off=0,loff=0;
  for(int i=0;i<10;i++){
    int32_t v=MONTH_DATA[frame][i];
    int w=v<0?snprintf(counts+off,sizeof(counts)-off,"%snull",i?",":""):snprintf(counts+off,sizeof(counts)-off,"%s%ld",i?",":"",(long)v);
    if(w>0)off+=w;
    loff+=snprintf(levels+loff,sizeof(levels)-loff,"%s%u",i?",":"",(unsigned)((AD::duty(v)*100+16)/32));
  }
  char totalStr[20],selectedStr[20];if(t<0)strcpy(totalStr,"null");else snprintf(totalStr,sizeof totalStr,"%ld",(long)t);if(n<0)strcpy(selectedStr,"null");else snprintf(selectedStr,sizeof selectedStr,"%ld",(long)n);
  snprintf(msg.text,sizeof msg.text,"{\"schema\":\"afterdark.monthly.v1\",\"resolution\":\"month\",\"source\":\"local_monthly_cache\",\"month_utc\":\"%04d-%02d\",\"mode\":\"%s\",\"node\":%d,\"counts\":[%s],\"levels\":[%s],\"available_node_total\":%s,\"selected_count\":%s,\"gauge_position\":%d,\"gauge_cap\":50000,\"status\":\"%s\"}",AD::year(frame),AD::month(frame),autoMode?"auto":"manual",node,counts,levels,totalStr,selectedStr,AD::position(n),n<0?"no_record":"recorded");
  if(outgoing)xQueueOverwrite(outgoing,&msg);Serial.println(msg.text);
}
void applyFrame(){uint8_t duty[10];for(int i=0;i<10;i++)duty[i]=AD::duty(MONTH_DATA[frame][i]);setLEDs(duty);targetCountGauge(AD::selected(frame,node));frameAt=millis();dirty=true;publishState();}
void publishHour(){
  Message msg{};char counts[150]={},levels[80]={};size_t off=0,loff=0;
  for(int i=0;i<10;i++){int32_t v=activeHour.counts[i];off+=v<0?snprintf(counts+off,sizeof(counts)-off,"%snull",i?",":""):snprintf(counts+off,sizeof(counts)-off,"%s%ld",i?",":"",(long)v);loff+=snprintf(levels+loff,sizeof(levels)-loff,"%s%u",i?",":"",(unsigned)((AD::hourDuty(v)*100+16)/32));}
  int32_t t=AD::hourTotal(activeHour);
  snprintf(msg.text,sizeof msg.text,"{\"schema\":\"afterdark.hourly.v1\",\"resolution\":\"hour\",\"source\":\"mqtt_hourly_archive\",\"playback\":\"v3_highlights\",\"frame\":%d,\"frame_count\":60,\"hour_utc\":\"%s\",\"mode\":\"auto\",\"node\":0,\"counts\":[%s],\"levels\":[%s],\"available_node_total\":%ld,\"selected_count\":%ld,\"gauge_position\":%d,\"gauge_cap\":50000,\"status\":\"recorded\"}",activeHighlight+1,activeHour.utc,counts,levels,(long)t,(long)t,AD::position(t));
  if(outgoing)xQueueOverwrite(outgoing,&msg);Serial.println(msg.text);
}
void applyHour(){uint8_t duty[10];for(int i=0;i<10;i++)duty[i]=AD::hourDuty(activeHour.counts[i]);fadeTo(duty);targetCountGauge(AD::hourTotal(activeHour));frameAt=millis();dirty=true;publishHour();}
void publishWaiting(){Message m{};snprintf(m.text,sizeof m.text,"{\"schema\":\"afterdark.hourly.v1\",\"resolution\":\"hour\",\"mode\":\"auto\",\"status\":\"waiting_archive\"}");if(outgoing)xQueueOverwrite(outgoing,&m);Serial.println(m.text);}
void serviceHourly(uint32_t now);
void startAuto(){startup=false;diagnostic=false;autoMode=true;field=-1;node=0;nextHighlight=0;activeHighlight=-1;haveHour=false;uint8_t d[10]={};setLEDs(d);targetCountGauge(0);frameAt=millis();dirty=true;publishWaiting();serviceHourly(frameAt);}
void receiveHighlights(){AD::HourFrame f;while(hourQueue&&xQueueReceive(hourQueue,&f,0)==pdTRUE){if(cachedHighlights<AD::HIGHLIGHT_COUNT&&strcmp(f.utc,AD::HIGHLIGHTS[cachedHighlights].utc)==0){highlightCache[cachedHighlights++]=f;if(!haveHour&&autoMode)dirty=true;Serial.printf("V3 highlight cached %d/60\n",cachedHighlights);}else Serial.println("ERROR: highlight order mismatch");}}
void serviceHourly(uint32_t now){
  if(haveHour&&now-frameAt<AUTO_HOLD_MS)return;
  if(nextHighlight<cachedHighlights){activeHighlight=nextHighlight;activeHour=highlightCache[nextHighlight];nextHighlight=(nextHighlight+1)%AD::HIGHLIGHT_COUNT;haveHour=true;applyHour();}
  else if(haveHour){haveHour=false;uint8_t d[10]={};fadeTo(d);targetCountGauge(0);dirty=true;publishWaiting();}
}
void selectFrame(int index,int selectedNode){startup=false;diagnostic=false;autoMode=false;field=-1;frame=index;node=selectedNode;applyFrame();}
// Build selection lists directly from the immutable monthly cache. Missing (-1)
// is not zero; a genuine recorded zero is selectable. ALL is node 0.
int menuNodes(int *out){int n=0;for(int k=0;k<=10;k++)if(AD::nearestRecorded(k,frame)>=0)out[n++]=k;return n;}
int menuYears(int *out){return AD::recordedYears(draftNode,out);}
int menuMonths(int *out){return AD::recordedMonths(draftNode,draftYear,out);}
void normalizeDraftDate(int preferredYear){
  int idx=AD::nearestRecorded(draftNode,AD::monthIndex(draftYear,draftMonth),preferredYear);
  if(idx>=0){draftYear=AD::year(idx);draftMonth=AD::month(idx);}
}
int potRaw(){int v=analogRead(POT_PIN);return REVERSE_POT?4095-v:v;}
// Selection is intentionally dark: cancel both the current PWM and any pending fade.
void enterField(int next){
  uint8_t off[10]={};setLEDs(off);
  field=next;entryPot=filtered;potArmed=false;lastBin=-1;dirty=true;
}
void startMenu(){
  startup=false;diagnostic=false;
  if(autoMode&&activeHour.utc[0]){int y,m;if(sscanf(activeHour.utc,"%d-%d",&y,&m)==2){int idx=AD::monthIndex(y,m);if(idx>=0)frame=idx;}}
  autoMode=false;draftYear=AD::year(frame);draftMonth=AD::month(frame);draftNode=node;
  if(AD::nearestRecorded(draftNode,frame)<0)draftNode=0;
  normalizeDraftDate(0);enterField(0);
  Message msg{};snprintf(msg.text,sizeof msg.text,"{\"schema\":\"afterdark.monthly.v1\",\"resolution\":\"month\",\"mode\":\"menu\",\"status\":\"selecting\",\"levels\":[0,0,0,0,0,0,0,0,0,0]}");
  if(outgoing)xQueueOverwrite(outgoing,&msg);Serial.println(msg.text);
}
void shortPress(){
  if(field<0||startup||diagnostic){startMenu();return;}
  if(field==0){normalizeDraftDate(0);enterField(1);}
  else if(field==1){normalizeDraftDate(draftYear);enterField(2);}
  else {int idx=AD::monthIndex(draftYear,draftMonth);if(idx>=0&&AD::selected(idx,draftNode)>=0)selectFrame(idx,draftNode);}
}
void servicePot(uint32_t now){
  if(now-potAt<25)return;potAt=now;filtered=(filtered*3+potRaw()+2)/4;if(field<0)return;
  if(!potArmed){if(abs(filtered-entryPot)<90)return;potArmed=true;}
  int choices[12];int bins=field==0?menuNodes(choices):field==1?menuYears(choices):menuMonths(choices);
  if(bins<=0)return;int b=filtered*bins/4096;if(b>=bins)b=bins-1;
  if(lastBin>=0&&b!=lastBin){int boundary=(b>lastBin?lastBin+1:lastBin)*4096/bins;if(abs(filtered-boundary)<35)return;}
  if(b==lastBin)return;lastBin=b;
  if(field==0){draftNode=choices[b];normalizeDraftDate(0);}
  else if(field==1){draftYear=choices[b];normalizeDraftDate(draftYear);}
  else draftMonth=choices[b];dirty=true;
}
// First debounced press opens the dark menu immediately. Subsequent short releases
// confirm one field each. A long press always restarts AUTO and consumes its release.
bool rawButton=HIGH,stableButton=HIGH,longHandled=false,menuOpenedOnPress=false;
uint32_t buttonChanged=0,pressAt=0;
void serviceButton(uint32_t now){
  bool v=digitalRead(BUTTON_PIN);
  if(v!=rawButton){rawButton=v;buttonChanged=now;}
  if(now-buttonChanged>=35&&rawButton!=stableButton){
    stableButton=rawButton;
    if(stableButton==LOW){
      pressAt=now;longHandled=false;menuOpenedOnPress=false;
      if(field<0||startup||diagnostic){startMenu();menuOpenedOnPress=true;}
    }else if(!longHandled){
      if(now-pressAt>=1000){longHandled=true;startAuto();}
      else if(!menuOpenedOnPress)shortPress();
    }
  }
  if(stableButton==LOW&&!longHandled&&now-pressAt>=1000){longHandled=true;startAuto();}
}
void drawScreen(){char a[32],b[32];if(startup){screen("AFTER DARK","LED SELF TEST");return;}if(diagnostic)return;
  if(field==0){if(draftNode==0)snprintf(b,sizeof b,"ALL      >PRESS");else snprintf(b,sizeof b,"NODE %02d  >PRESS",draftNode);screen("SELECT SENSOR",b);return;}
  if(field==1||field==2){char label[5];if(draftNode==0)strcpy(label,"ALL");else snprintf(label,sizeof label,"N%02d",draftNode);
    if(field==1){snprintf(a,sizeof a,"SELECT YEAR %s",label);snprintf(b,sizeof b,"%04d  >PRESS",draftYear);}
    else{snprintf(a,sizeof a,"SELECT MONTH %s",label);snprintf(b,sizeof b,"%04d-%02d >PRESS",draftYear,draftMonth);}screen(a,b);return;}
  if(autoMode){if(!haveHour){snprintf(b,sizeof b,"LOADING %02d/60",cachedHighlights);screen("HOURLY AUTO",b);return;}snprintf(a,sizeof a,"%.10s %.2s:00",activeHour.utc,activeHour.utc+11);snprintf(b,sizeof b,"%02d/60 H:%ld",activeHighlight+1,(long)AD::hourTotal(activeHour));screen(a,b);return;}
  if(node==0)snprintf(a,sizeof a,"%04d-%02d ALL %c",AD::year(frame),AD::month(frame),autoMode?'A':'M');else snprintf(a,sizeof a,"%04d-%02d N%02d",AD::year(frame),AD::month(frame),node);
  int32_t n=AD::selected(frame,node);if(n<0)strcpy(b,"NO RECORD");else snprintf(b,sizeof b,"COUNT:%ld",(long)n);screen(a,b);
}


// Explicit opt-in gauge wizard. Nothing in the normal menu or LED mapping is changed.
bool gaugeWizard=false;
GaugeDraft draft={};
int gaugeStep=0; uint32_t gaugeMoveAt=0;
bool gaugePaused=false;
void gaugePrint(const uint16_t *p,int n){for(int i=0;i<n;i++)Serial.printf("%ld = %u us\n",(long)GaugeCal::TICKS[i],(unsigned)p[i]);}
void gaugeDiscardRemote(){if(incoming){Selection ignored;while(xQueueReceive(incoming,&ignored,0)==pdTRUE){}}}
bool draftValid(const GaugeDraft &d){
  if(d.lo<GaugeCal::LOW_US||d.hi>GaugeCal::HIGH_US||d.lo>=d.hi||d.step>GaugeCal::N)return false;
  for(int i=0;i<d.step;i++){
    if(d.points[i]<d.lo||d.points[i]>d.hi)return false;
    if(i>0&&(d.points[i]==d.points[i-1]||(i>1&&((d.points[1]>d.points[0])!=(d.points[i]>d.points[i-1])))))return false;
  }return true;
}
bool storeDraft(const GaugeDraft &d){Preferences p;if(!p.begin("ad-gauge",false))return false;bool ok=p.putBytes("draft69",&d,sizeof d)==sizeof d;p.end();return ok;}
bool readDraft(GaugeDraft &d){Preferences p;if(!p.begin("ad-gauge",true))return false;bool ok=p.getBytesLength("draft69")==sizeof d&&p.getBytes("draft69",&d,sizeof d)==sizeof d;p.end();return ok&&draftValid(d);}
bool clearDraft(){Preferences p;if(!p.begin("ad-gauge",false))return false;bool ok=p.getBytesLength("draft69")==0||p.remove("draft69");p.end();return ok;}
void gaugeScreen(){char a[24],b[24];if(gaugePaused){screen("GAUGE PAUSED","RESUME / AUTO");return;}if(gaugeStep==GaugeCal::N){screen("9/9 SAVED","CONFIRM / BACK");return;}snprintf(a,sizeof a,"%d/9 TARGET %ld",gaugeStep+1,(long)GaugeCal::TICKS[gaugeStep]);snprintf(b,sizeof b,"%dus SAVE",servoTarget);screen(a,b);}
void gaugeHold(){servoTarget=servoNow;servoEnabled=false;if(servoOK)ledcWrite(SERVO_PIN,0);}
void gaugeEnter(const GaugeDraft &d){draft=d;gaugeStep=d.step;startup=false;autoMode=false;diagnostic=true;field=-1;dirty=false;gaugeWizard=true;gaugePaused=false;gaugeHold();uint8_t off[10]={};setLEDs(off);gaugeDiscardRemote();gaugeScreen();Serial.println("GAUGE: PWM OFF. US value / LIMITS lo hi / SAVE / BACK / CONFIRM / STOP / GAUGE RESUME");gaugePrint(draft.points,gaugeStep);}
void gaugeStart(int lo,int hi){
  if(!servoOK){Serial.println("ERROR: servo PWM unavailable");return;}
  if(lo<GaugeCal::LOW_US||hi>GaugeCal::HIGH_US||lo>=hi){Serial.println("Range: 600..2400 only; test safe mechanical limits first");return;}
  GaugeDraft existing;if(readDraft(existing)){Serial.println("Draft exists: GAUGE RESUME or GAUGE RESET first");return;}
  GaugeDraft d={};d.lo=lo;d.hi=hi;if(!storeDraft(d)){Serial.println("Draft write failed");return;}gaugeEnter(d);
}
void gaugeSave(){
  if(!gaugeWizard||gaugePaused||!servoEnabled||gaugeStep>=GaugeCal::N){Serial.println("Use US first, or CONFIRM when complete");return;}
  if(servoNow!=servoTarget||millis()-gaugeMoveAt<1000){Serial.println("Wait for needle, then SAVE again");return;}
  GaugeDraft d=draft;d.points[d.step++]=servoTarget;
  if(!draftValid(d)){Serial.println("Invalid tick order");return;}
  if(!storeDraft(d)){Serial.println("Draft save failed; retry SAVE");return;}
  draft=d;gaugeStep=d.step;gaugeScreen();gaugePrint(draft.points,gaugeStep);
  if(gaugeStep==GaugeCal::N)Serial.println("All 9 saved. CONFIRM to commit; BACK to revise. AUTO separately starts playback.");
}
// Leaving the wizard never deletes a draft or enables PWM while it exists.
void gaugeFinish(){gaugeWizard=false;gaugePaused=false;rawButton=stableButton=digitalRead(BUTTON_PIN);buttonChanged=millis();longHandled=stableButton==LOW;menuOpenedOnPress=false;pressAt=millis();gaugeDiscardRemote();GaugeDraft pending;if(readDraft(pending)){gaugeHold();Serial.println("Draft retained; normal playback, PWM OFF. GAUGE RESUME when ready.");}else enableSavedGauge();startAuto();}
void restoreGaugeAtBoot(){GaugeDraft pending;if(readDraft(pending)){gaugeHold();Serial.println("Draft retained; normal boot, PWM OFF. GAUGE RESUME when ready.");}else enableSavedGauge();}
void serviceGauge(uint32_t now){(void)now;} // Serial-only: no ADC noise or button can move the needle.
bool gaugeCommand(const char *s){
  int lo,hi,n;long count;char extra;
  if(!strcmp(s,"GAUGE SHOW")||!strcmp(s,"STATUS")){Serial.printf("V6.9.3 | mode %s | software 600..2400 us | PWM %s, pulse %d, target %d, committed %d\n",gaugeWizard?(gaugePaused?"GAUGE PAUSED":"GAUGE ACTIVE"):"NORMAL",servoEnabled?"ON":"OFF",servoNow,servoTarget,gaugeSavedOK);if(gaugeSavedOK)gaugePrint(gaugeSaved,GaugeCal::N);GaugeDraft d;if(readDraft(d)){Serial.printf("Draft %u/9, range %u..%u\n",d.step,d.lo,d.hi);gaugePrint(d.points,d.step);}return true;}
  if(!strcmp(s,"GAUGE RESUME")){GaugeDraft d;if(readDraft(d))gaugeEnter(d);else Serial.println("No draft");return true;}
  if(!strcmp(s,"GAUGE RESET")){if(clearDraft()){gaugeHold();gaugeWizard=true;gaugePaused=true;draft={};gaugeStep=0;startup=false;autoMode=false;diagnostic=true;field=-1;dirty=false;gaugeScreen();Serial.println("Draft cleared. GAUGE to start again.");}else Serial.println("Draft clear failed");return true;}
  if(!strcmp(s,"GAUGE")){gaugeStart(1200,1800);return true;}
  if(sscanf(s,"GAUGE %d %d %c",&lo,&hi,&extra)==2){gaugeStart(lo,hi);return true;}
  if(!strcmp(s,"STOP")||!strcmp(s,"GAUGE CANCEL")){gaugeHold();gaugeWizard=true;gaugePaused=true;startup=false;autoMode=false;diagnostic=true;field=-1;dirty=false;gaugeScreen();Serial.println("PWM OFF; draft retained. GAUGE RESUME or AUTO");return true;}
  if(!gaugeWizard&&sscanf(s,"GAUGE TEST %ld %c",&count,&extra)==1&&count>=0&&count<=INT32_MAX){GaugeDraft pending;if(readDraft(pending)){Serial.println("Draft pending; GAUGE RESUME or GAUGE RESET first");return true;}if(!gaugeSavedOK||!servoOK){Serial.println("Calibration required");return true;}startup=false;autoMode=false;diagnostic=true;field=-1;dirty=false;enableSavedGauge();targetCountGauge((int32_t)count);return true;}
  if(!strcmp(s,"AUTO")){gaugeFinish();return true;}
  if(!gaugeWizard)return false;
  if(gaugePaused){Serial.println("GAUGE RESUME or GAUGE to continue");return true;}
  // Adjust the active draft envelope without losing already saved points or moving the needle.
  if(sscanf(s,"LIMITS %d %d %c",&lo,&hi,&extra)==2){
    if(lo<GaugeCal::LOW_US||hi>GaugeCal::HIGH_US||lo>=hi){Serial.println("Range: 600..2400 only");return true;}
    GaugeDraft d=draft;d.lo=lo;d.hi=hi;
    if(!draftValid(d)){Serial.println("New limits exclude saved ticks; BACK or RESET first");return true;}
    if(!storeDraft(d)){Serial.println("Draft save failed");return true;}
    draft=d;gaugeHold();gaugeScreen();Serial.printf("Draft range %d..%d; PWM OFF. Send US to move.\n",lo,hi);return true;
  }
  if(!strcmp(s,"SAVE")){gaugeSave();return true;}
  if(!strcmp(s,"BACK")){if(gaugeStep>0){GaugeDraft d=draft;d.points[--d.step]=0;if(storeDraft(d)){draft=d;gaugeStep=d.step;gaugeScreen();}else Serial.println("Draft save failed");}return true;}
  if(!strcmp(s,"CONFIRM")){if(gaugeStep!=GaugeCal::N||!GaugeCal::valid(draft.points)){Serial.println("Complete all nine ticks first");return true;}Preferences p;bool ok=p.begin("ad-gauge",false);if(ok){ok=p.putBytes("ticks9v2",draft.points,sizeof gaugeSaved)==sizeof gaugeSaved;p.end();}if(!ok){Serial.println("Commit failed; retry CONFIRM");return true;}memcpy(gaugeSaved,draft.points,sizeof gaugeSaved);gaugeSavedOK=true;if(!clearDraft()){Serial.println("Commit saved but draft clear failed; retry CONFIRM");return true;}gaugeHold();gaugePaused=true;screen("GAUGE SAVED","SEND AUTO");Serial.println("Committed. Send AUTO to start playback.");return true;}
  if(sscanf(s,"US %d %c",&n,&extra)==1){if(!servoOK||n<draft.lo||n>draft.hi||gaugeStep>=GaugeCal::N){Serial.printf("US rejected: draft range %u..%u; step %d/9\n",draft.lo,draft.hi,gaugeStep);return true;}if(!servoEnabled){servoNow=servoTarget=n;servoEnabled=true;writeServo(n);}else servoTarget=n;gaugeMoveAt=millis();gaugeScreen();return true;}
  Serial.println("Gauge: US / LIMITS lo hi / SAVE / BACK / CONFIRM / STOP / STATUS / AUTO");return true;
}

#if AFTERDARK_ENABLE_MQTT
WiFiClient net;PubSubClient mqtt(net);
char topicState[128],topicSelect[128],topicAuto[128],topicPart[128];
static AD::HourDecoder decoder;
int nextPart=0;bool awaitingPart=false,partAccepted=false;uint32_t requestAt=0;
static AD::HourFrame selectedFrames[AD::HIGHLIGHT_COUNT];size_t selectedCount=0,selectedRead=0;
void onMQTT(char *topic,byte *payload,unsigned int len){
  if(awaitingPart&&!partAccepted&&nextPart<AD::HIGHLIGHT_PART_COUNT&&strcmp(topic,topicPart)==0){
    selectedRead=selectedCount=0;
    if(AD::extractHighlights(decoder,AD::HIGHLIGHT_PARTS[nextPart],payload,len,selectedFrames,selectedCount)){selectedRead=0;partAccepted=true;}
    else Serial.printf("Hourly part %d rejected (size/CRC/format); check V6 archive upload\n",nextPart);
    return;
  }
  if(len>=64)return;char s[64];memcpy(s,payload,len);s[len]=0;Selection cmd{};
  if(strcmp(topic,topicAuto)==0&&strcmp(s,"AUTO")==0)cmd={-1,0};
  else if(strcmp(topic,topicSelect)==0){int y,m,n;char extra;if(sscanf(s,"%d,%d,%d %c",&y,&m,&n,&extra)!=3||n<0||n>10)return;int idx=AD::monthIndex(y,m);if(idx<0)return;cmd={idx,n};}
  else return;xQueueOverwrite(incoming,&cmd);
}
void networkTask(void *){
  snprintf(topicState,sizeof topicState,"%s/state",MQTT_BASE);snprintf(topicSelect,sizeof topicSelect,"%s/select",MQTT_BASE);snprintf(topicAuto,sizeof topicAuto,"%s/auto",MQTT_BASE);
  WiFi.mode(WIFI_STA);WiFi.setAutoReconnect(true);WiFi.begin(WIFI_SSID,WIFI_PASSWORD);mqtt.setServer(MQTT_HOST,MQTT_PORT);mqtt.setCallback(onMQTT);
  if(!mqtt.setBufferSize(HOUR_MQTT_BUFFER)){Serial.println("ERROR: MQTT hourly buffer allocation failed");vTaskDelete(nullptr);return;}
  mqtt.setSocketTimeout(5);mqtt.setKeepAlive(30);char clientId[48];snprintf(clientId,sizeof clientId,"afterdark-v6-%llx",(unsigned long long)ESP.getEfuseMac());uint32_t lastTry=0;bool tried=false;Message last{};bool pending=false;
  for(;;){
    Message m;if(xQueueReceive(outgoing,&m,0)==pdTRUE){last=m;pending=true;}
    // Drain decoded frames without blocking network keepalive or UI; preserve order even in monthly mode.
    while(selectedRead<selectedCount&&xQueueSend(hourQueue,&selectedFrames[selectedRead],0)==pdTRUE)++selectedRead;
    if(WiFi.status()==WL_CONNECTED){
      if(!mqtt.connected()&&(!tried||millis()-lastTry>=5000)){
        tried=true;lastTry=millis();
        if(mqtt.connect(clientId,MQTT_USER,MQTT_PASSWORD)){awaitingPart=false;bool a=mqtt.subscribe(topicSelect,1),b=mqtt.subscribe(topicAuto,1);Serial.printf("MQTT connected, subscriptions %d/%d\n",a,b);pending=last.text[0]!=0;}
      }
      if(mqtt.connected()){
        mqtt.loop();
        if(mqtt.connected()){
          if(partAccepted){mqtt.unsubscribe(topicPart);awaitingPart=false;partAccepted=false;++nextPart;Serial.printf("V3 highlight chunks loaded %d/%d\n",nextPart,AD::HIGHLIGHT_PART_COUNT);}
          if(awaitingPart&&millis()-requestAt>=15000){mqtt.unsubscribe(topicPart);awaitingPart=false;Serial.println("Waiting for hourly retained part; retry");}
          if(!awaitingPart&&nextPart<AD::HIGHLIGHT_PART_COUNT&&selectedRead==selectedCount){const auto &p=HOUR_PARTS[AD::HIGHLIGHT_PARTS[nextPart]];snprintf(topicPart,sizeof topicPart,"%s/%04d/%02d/part-%03d",HOURLY_BASE,AD::year(p.month),AD::month(p.month),p.part);if(mqtt.subscribe(topicPart,1)){awaitingPart=true;requestAt=millis();}}
          if(pending&&mqtt.publish(topicState,last.text,false))pending=false;
        }
      }
    }else if(mqtt.connected())mqtt.disconnect();
    vTaskDelay(pdMS_TO_TICKS(25));
  }
}
#endif
char serialLine[80];size_t serialLen=0;bool serialOverflow=false;
void serialCommand(const char *s){if(!strcmp(s,"ADC")){Serial.printf("ADC raw=%d filtered=%d button=%s\n",potRaw(),filtered,digitalRead(BUTTON_PIN)==LOW?"PRESSED":"RELEASED");return;}if(gaugeCommand(s))return;int y,m,n;char extra;if(sscanf(s,"SELECT %d-%d %d %c",&y,&m,&n,&extra)==3&&n>=0&&n<=10){int idx=AD::monthIndex(y,m);if(idx>=0){selectFrame(idx,n);return;}}if(sscanf(s,"CAL %d %c",&n,&extra)==1&&n>=0&&n<=100){startup=false;autoMode=false;diagnostic=true;field=-1;targetGauge(n*10);char b[20];snprintf(b,sizeof b,"%d%% %dus",n,servoTarget);screen("GAUGE CAL",b);Serial.printf("CAL %d%% -> %dus\n",n,servoTarget);return;}if(sscanf(s,"LED %d %c",&n,&extra)==1&&n>=0&&n<=10){startup=false;autoMode=false;diagnostic=true;field=-1;uint8_t d[10]={};if(n)d[n-1]=LED_TEST_DUTY;setLEDs(d);char b[20];snprintf(b,sizeof b,"NODE %d",n);screen("LED TEST",b);return;}if(strcmp(s,"TEST")==0){startup=true;autoMode=true;diagnostic=false;field=-1;beginSelfTest();dirty=true;return;}Serial.println("Commands: ADC | STATUS | AUTO | SELECT YYYY-MM 0..10 | CAL 0..100 | LED 0..10 | TEST | GAUGE | GAUGE SHOW | GAUGE TEST count");}
void serviceSerial(){while(Serial.available()){char c=Serial.read();if(c=='\r')continue;if(c=='\n'){if(!serialOverflow&&serialLen){serialLine[serialLen]=0;serialCommand(serialLine);}serialLen=0;serialOverflow=false;}else if(serialLen<sizeof serialLine-1&&!serialOverflow)serialLine[serialLen++]=c;else serialOverflow=true;}}
// Boot-only gate: no PWM, network task, playback, or normal input handling until wake.
// Only diagnostics and an explicit manual wake are accepted during standby.
// A separate local line buffer ensures no queued calibration command leaks through.
void waitForStartupGesture(){
  for(auto p:LED_PINS){pinMode(p,OUTPUT);digitalWrite(p,LOW);}
  pinMode(SERVO_PIN,OUTPUT);digitalWrite(SERVO_PIN,LOW);
  initLCD(true); // clear display and turn off RGB backlight while waiting
  int sum=0;for(int i=0;i<8;i++){sum+=potRaw();delay(10);}
  StartupGesture::Gate gate((sum+4)/8);
  Serial.println("STANDBY: turn knob >20 deg (estimated) or send WAKE; ADC / STATUS available");
  char line[24]={};size_t len=0;bool overflow=false,manualWake=false;
  do{
    while(Serial.available()){
      char c=Serial.read();if(c=='\r')continue;
      if(c=='\n'){
        line[len]=0;
        if(!overflow&&len){
          if(!strcmp(line,"WAKE")){manualWake=true;break;}
          if(!strcmp(line,"ADC")||!strcmp(line,"STATUS"))Serial.printf("V6.9.3 STANDBY | ADC raw=%d filtered=%d origin=%d button=%s | turn knob or send WAKE\n",potRaw(),gate.filtered,gate.origin,digitalRead(BUTTON_PIN)==LOW?"PRESSED":"RELEASED");
          else Serial.println("STANDBY: use ADC, STATUS or WAKE");
        }
        len=0;overflow=false;
      }else if(len<sizeof line-1&&!overflow)line[len++]=c;else overflow=true;
    }
    if(manualWake){gate.filtered=potRaw();break;}
    delay(25);
  }while(!gate.update(potRaw(),millis()));
  while(Serial.available())Serial.read();
  filtered=gate.filtered;
  Serial.println("WAKE: startup gesture latched until reset");
}
void setup(){Serial.begin(115200);pinMode(BUTTON_PIN,INPUT_PULLUP);analogReadResolution(12);analogSetPinAttenuation(POT_PIN,ADC_11db);waitForStartupGesture();filtered=potRaw();loadGauge();initOutputs();restoreGaugeAtBoot();initLCD(false);beginSelfTest();screen("AFTER DARK","LED SELF TEST");
#if AFTERDARK_ENABLE_MQTT
  outgoing=xQueueCreate(1,sizeof(Message));incoming=xQueueCreate(1,sizeof(Selection));hourQueue=xQueueCreate(16,sizeof(AD::HourFrame));if(outgoing&&incoming&&hourQueue){if(xTaskCreate(networkTask,"afterdark-mqtt",8192,nullptr,1,nullptr)!=pdPASS)Serial.println("WARN: MQTT task not started");}else Serial.println("WARN: MQTT queue allocation failed");
#else
  Serial.println("No secrets.h: hourly playback waits; monthly selection works offline");
#endif
Serial.println("AFTER DARK V6.9.3 READY | ADC / STATUS / GAUGE RESUME / AUTO");
}
void loop(){uint32_t now=millis();receiveHighlights();serviceSerial();if(gaugeWizard){gaugeDiscardRemote();now=millis();serviceGauge(now);serviceServo(now);delay(2);return;}if(incoming){Selection s;if(xQueueReceive(incoming,&s,0)==pdTRUE){if(s.index<0)startAuto();else selectFrame(s.index,s.node);}}now=millis();serviceButton(now);servicePot(now);now=millis();if(startup){if(now-bootAt>=SELF_TEST_MS)startAuto();else serviceSelfTest(now);}else if(autoMode&&!diagnostic&&field<0){serviceHourly(now);}serviceFade(now);serviceServo(now);if(dirty){drawScreen();dirty=false;}delay(2);}
