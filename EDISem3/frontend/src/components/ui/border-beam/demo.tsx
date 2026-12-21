import { AtSign, ChevronDown, ArrowUp } from 'lucide-react'
import { BorderBeam } from '@/components/ui/border-beam'

const chip = 'inline-flex items-center gap-1 rounded-full bg-white/[.04] shadow-[inset_0_1px_0_#ffffff0a,inset_0_0_0_1px_#ffffff05]'

function ChatInput() {
  return (
    <div className="relative flex h-[122px] w-[348px] max-w-full flex-col overflow-hidden rounded-[20px] bg-[#1d1d1d] p-[7px] pb-2 font-sans text-xs text-[#caccd2] shadow-[inset_0_0_0_1px_#2c2f3685,inset_0_0_50px_#ffffff05]">
      <span className={chip+' ml-px h-6 w-fit px-1'}><AtSign size={16} color="#808388" /></span>
      <div className="px-1 pt-4 text-[13px] leading-4 text-[#4e4e4e]">Build anything...</div>
      <div className="mt-auto flex items-center gap-2">
        {['Agent','Auto'].map(label=><span key={label} className={chip+' h-6 pl-2 pr-1.5'}>{label}<ChevronDown size={16} opacity={0.6}/></span>)}
        <span className={chip+' ml-auto size-7 justify-center'}><ArrowUp size={16}/></span>
      </div>
    </div>
  )
}

export default function Default() {
  return (
    <div className="mx-auto flex min-h-[360px] w-[600px] max-w-full items-center justify-center rounded-3xl bg-[#0d0d0f] p-4">
      <BorderBeam size="md" colorVariant="colorful" style={{maxWidth:'100%'}}><ChatInput /></BorderBeam>
    </div>
  )
}
