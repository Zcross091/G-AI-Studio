; Ensure any tray-minimized G AI Studio instance is closed before NSIS overwrites files.
!macro NSIS_HOOK_PREINSTALL
  nsExec::ExecToLog 'taskkill /IM g-ai-studio.exe'
  Sleep 300
  nsExec::ExecToLog 'taskkill /F /IM g-ai-studio.exe'
  Sleep 400
!macroend
