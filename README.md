# Quest Chibi-ASR + VRChat OSC
Speech is recognized locally. Only explicit send requests transmit a transcript, encrypted to a paired LAN bridge on TCP 5444. The bridge forwards plain OSC to the configured Quest. Use a trusted home network. No server keys or PC configuration are included here.

- chibi-runtime 0.6.0 (ASR subset) https://github.com/simulacra-inc/chibi-runtime
- chibi-asr int8 model https://huggingface.co/simulacra-inc/chibi-asr/tree/bee9f64dd4298ae1edae0ddcab22ff058512387f

Both use Apache License 2.0. See LICENSE.txt.

Runtime paths adapted for GitHub Pages. The model is split into two binary files and verified after joining.
