_aurix() {
  local current previous
  current="${COMP_WORDS[COMP_CWORD]}"
  previous="${COMP_WORDS[COMP_CWORD-1]}"

  case "$previous" in
    pane)
      mapfile -t COMPREPLY < <(compgen -W "info lyrics clock bubbles cava" -- "$current")
      return
      ;;
    update)
      mapfile -t COMPREPLY < <(compgen -W "--check" -- "$current")
      return
      ;;
    start | restart)
      mapfile -t COMPREPLY < <(compgen -W "--keep" -- "$current")
      return
      ;;
  esac

  mapfile -t COMPREPLY < <(compgen -W "start stop restart settings offset doctor update pane --keep --version --help" -- "$current")
}

complete -F _aurix aurix
