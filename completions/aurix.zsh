#compdef aurix

_aurix() {
  local -a commands
  commands=(
    'start:open every pane'
    'stop:close the dashboard'
    'restart:close and reopen all panes'
    'settings:edit every option interactively'
    'offset:shift the lyrics timing'
    'doctor:show detected compositor, monitor and tools'
    'update:update to the newest version'
    'pane:run a single pane in this terminal'
  )

  if (( CURRENT == 2 )); then
    _describe -t commands 'command' commands
    return
  fi

  case $words[2] in
    pane) _values 'pane' info lyrics clock bubbles cava ;;
    update) _values 'option' --check ;;
    start | restart) _values 'option' --keep ;;
  esac
}

_aurix "$@"
