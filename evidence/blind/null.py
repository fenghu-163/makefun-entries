import os
name=os.listdir(os.environ['MAKEFUN_INPUT_DIR'])[0]
open(os.path.join(os.environ['MAKEFUN_OUTPUT_DIR'],name[:-3]+'.out'),'wb').close()
