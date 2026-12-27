import { useEffect, useId, useState } from 'react';
import { pegsAPI } from '../api';
import { asList } from '../utils/field';

/** Champ PEG : saisie libre, avec les PEG enregistrés en suggestion (évite « 10L-XC5SS » / « 10L XC5SS »). */
export default function PegInput(props) {
  const listId = useId();
  const [pegs, setPegs] = useState([]);

  useEffect(() => {
    pegsAPI.list().then(({ data }) => setPegs(asList(data))).catch(() => {}); // hors ligne : saisie libre
  }, []);

  return (
    <>
      <input type="text" list={listId} className="form-input" placeholder="Ex : 10L-XC5SS" {...props} />
      <datalist id={listId}>
        {pegs.map((peg) => <option key={peg._id} value={peg.peg_id}>{peg.zone}</option>)}
      </datalist>
    </>
  );
}
