<?php

declare(strict_types=1);

it('answers 401, not 500, to a guest who does not ask for JSON', function () {
    $this->get('/api/me')->assertStatus(401);
});
