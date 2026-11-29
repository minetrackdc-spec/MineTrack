import json
import os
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


def decide(message: str, can_view_users: bool) -> AssistantDecision:
    token = os.getenv('AI_GATEWAY_API_KEY') or os.getenv('VERCEL_OIDC_TOKEN')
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
