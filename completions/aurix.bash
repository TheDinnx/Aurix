_aurix() {
  local current previous
  current="${COMP_WORDS[COMP_CWORD]}"
  previous="${COMP_WORDS[COMP_CWORD-1]}"

  case "$previous" in
    pane)
      mapfile -t COMPREPLY < <(compgen -W "cover clock lyrics cava fastfetch" -- "$current")
      return
      ;;
    update)
      mapfile -t COMPREPLY < <(compgen -W "--check" -- "$current")
      return
      ;;
  esac

  mapfile -t COMPREPLY < <(compgen -W "start stop restart settings update fastfetch pane --version --help" -- "$current")
}

complete -F _aurix aurix
