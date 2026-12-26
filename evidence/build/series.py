from warm import *
d=data('orig')
for m in [A,B,C,AB]:compare(m,d,8,8,'warm'+m.__name__)
