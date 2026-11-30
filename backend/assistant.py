import json
import os
import re
from typing import Literal
from urllib.request import Request, urlopen

from pydantic import BaseModel, Field


Task = Literal['reply', 'count_pegs', 'count_pending_users']


class AssistantRequest(BaseModel):
    message: str = Field(default='', max_length=1500)
    action: Literal['count_pegs', 'count_pending_users'] | None = None


class AssistantDecision(BaseModel):
    action: Task
    reply: str


def local_decision(message: str) -> AssistantDecision | None:
    normalized = message.lower().strip().rstrip('!?. ').strip()
    if normalized in {'salut', 'bonjour', 'bonsoir', 'hello', 'hi'}:
        reply = 'Hello! How can I help with MineTrack?' if normalized in {'hello', 'hi'} else 'Bonjour ! Comment puis-je t’aider sur MineTrack ?'
        return AssistantDecision(action='reply', reply=reply)
    if re.fullmatch(r'(?:compte(?:r)? les peg[s]?|combien de peg[s]?|count pegs)', normalized):
        return AssistantDecision(action='count_pegs', reply='')
    if normalized in {'demandes en attente', 'compter les demandes en attente', 'count pending requests'}:
        return AssistantDecision(action='count_pending_users', reply='')
    return None


def decide(message: str, can_view_users: bool, oidc_token: str | None = None) -> AssistantDecision:
    token = oidc_token or os.getenv('AI_GATEWAY_API_KEY') or os.getenv('VERCEL_OIDC_TOKEN')
    if not token:
        raise RuntimeError('AI Gateway credentials missing')

    tasks = 'count_pegs pour compter les PEG.'
    if can_view_users:
        tasks += ' count_pending_users pour compter les demandes de compte en attente.'
    instructions = (
        'Tu es l’assistant MineTrack, une application de gestion minière. '
        'Pour répondre à une question générale sur MineTrack ou rédiger un court brouillon, '
        'choisis reply et rédige le texte dans reply, dans la langue de la demande. '
        'Factuellement, les PEG sont regroupés par zone et les demandes de compte se consultent '
        'via Menu puis Utilisateurs pour les responsables autorisés. '
        'N’invente pas de chiffres, de fonctionnalités ni de résultats. Ne prétends pas modifier les données. '
        'Tu ne peux exécuter que ces tâches de lecture : ' + tasks +
        ' Pour une tâche de lecture, laisse reply vide. Pour les autres demandes, explique tes limites.'
    )
    payload = {
        'model': 'google/gemini-2.5-flash-lite',
        'messages': [
            {'role': 'system', 'content': instructions},
            {'role': 'user', 'content': message},
        ],
        'max_tokens': 650,
        'response_format': {
            'type': 'json_schema',
            'json_schema': {
                'name': 'minetrack_task',
                'strict': True,
                'schema': {**AssistantDecision.model_json_schema(), 'additionalProperties': False},
            },
        },
    }
    request = Request(
        'https://ai-gateway.vercel.sh/v1/chat/completions',
        data=json.dumps(payload).encode(),
        headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'},
    )
    with urlopen(request, timeout=12) as response:
        result = json.load(response)
    return AssistantDecision.model_validate_json(result['choices'][0]['message']['content'])
