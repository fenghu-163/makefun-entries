import ctypes as ct,time
def gate(label):
 while True:
  a=(ct.c_ulonglong*8)()
  a[0]=64
  assert ct.windll.kernel32.GlobalMemoryStatusEx(ct.byref(a))
  m=a[2]>>20
  with open('ram.txt','a') as f:print(time.strftime('%H:%M:%S'),label,m,file=f)
  if m>=1536:return
  time.sleep(10)
if __name__=='__main__':gate('verify')
