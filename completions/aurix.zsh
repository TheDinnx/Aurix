#compdef aurix

_aurix() {
  local -a commands
  commands=(
    'start:open every enabled pane'
    'stop:close the dashboard'
    'restart:close and reopen all panes'
    'settings:edit every option interactively'
    'update:update through your AUR helper'
    'fastfetch:preview fastfetch with your own text and logo'
    'pane:run a single pane in this terminal'
  )

  if (( CURRENT == 2 )); then
    _describe -t commands 'command' commands
    return
  fi

  case $words[2] in
    pane) _values 'pane' cover clock lyrics cava fastfetch ;;
    update) _values 'option' --check ;;
  esac
}

_aurix "$@"
